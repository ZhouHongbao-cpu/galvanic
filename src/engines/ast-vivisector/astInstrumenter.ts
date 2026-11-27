import * as acorn from 'acorn';
import { generate } from 'astring';
import { stripTypeScriptSafe } from './staticAutopsy';

interface MutableAstNode {
  type: string;
  id?: { type: string; name: string } | null;
  key?: { type?: string; name?: string; value?: unknown };
  value?: MutableAstNode | null;
  kind?: string;
  generator?: boolean;
  async?: boolean;
  body?: MutableAstNode | MutableAstNode[];
  expression?: boolean | MutableAstNode;
  consequent?: MutableAstNode | MutableAstNode[];
  alternate?: MutableAstNode | null;
  declaration?: MutableAstNode | null;
  declarations?: MutableAstNode[];
  init?: MutableAstNode | null;
  callee?: MutableAstNode;
  arguments?: MutableAstNode[];
  params?: MutableAstNode[];
  loc?: {
    start: { line: number; column: number };
    end: { line: number; column: number };
  };
  [key: string]: unknown;
}

const UNCONDITIONAL_TERMINATORS = new Set([
  'ReturnStatement',
  'ThrowStatement',
  'BreakStatement',
  'ContinueStatement',
]);

export interface InstrumentedBundle {
  readonly runnableScript: string;
  readonly hasTopLevelInvocation: boolean;
}

function extractBoundIdentifiers(pattern: MutableAstNode | null | undefined): string[] {
  if (!pattern || typeof pattern !== 'object') return [];
  if (pattern.type === 'Identifier' && typeof (pattern as { name?: unknown }).name === 'string') {
    return [(pattern as unknown as { name: string }).name];
  }
  if (pattern.type === 'ArrayPattern') {
    const els = (pattern as unknown as { elements?: Array<MutableAstNode | null> }).elements ?? [];
    const names: string[] = [];
    for (const el of els) {
      if (el) names.push(...extractBoundIdentifiers(el));
    }
    return names;
  }
  if (pattern.type === 'ObjectPattern') {
    const props = (pattern as unknown as { properties?: MutableAstNode[] }).properties ?? [];
    const names: string[] = [];
    for (const p of props) {
      if (p.type === 'RestElement') {
        names.push(...extractBoundIdentifiers(p.argument as MutableAstNode));
      } else {
        names.push(...extractBoundIdentifiers(p.value as MutableAstNode));
      }
    }
    return names;
  }
  if (pattern.type === 'AssignmentPattern') {
    return extractBoundIdentifiers((pattern as unknown as { left?: MutableAstNode }).left);
  }
  if (pattern.type === 'RestElement') {
    return extractBoundIdentifiers((pattern as unknown as { argument?: MutableAstNode }).argument);
  }
  return [];
}

function buildTrailingVarReturnStmt(varDeclStmt: MutableAstNode): MutableAstNode | null {
  if (varDeclStmt.type !== 'VariableDeclaration' || !Array.isArray(varDeclStmt.declarations)) {
    return null;
  }
  const names: string[] = [];
  for (const decl of varDeclStmt.declarations) {
    names.push(...extractBoundIdentifiers(decl.id as unknown as MutableAstNode));
  }
  if (names.length === 0) return null;
  if (names.length === 1) {
    return parseHelperStmt(`return ${names[0]};`);
  }
  return parseHelperStmt(`return ({ ${names.join(', ')} });`);
}

function parseHelperStmt(code: string): MutableAstNode {
  const prog = acorn.parse(code, {
    ecmaVersion: 'latest',
    sourceType: 'script',
    allowReturnOutsideFunction: true,
  }) as unknown as {
    body: MutableAstNode[];
  };
  return prog.body[0];
}

function cloneAst<T>(node: T): T {
  return JSON.parse(JSON.stringify(node)) as T;
}

function normalizeModuleDeclarations(programBody: MutableAstNode[]): {
  body: MutableAstNode[];
  hasTopLevelCall: boolean;
  lastNamedFn: { name: string; paramCount: number } | null;
} {
  const out: MutableAstNode[] = [];
  let hasTopLevelCall = false;
  let lastNamedFn: { name: string; paramCount: number } | null;
  lastNamedFn = null;

  for (const stmt of programBody) {
    if (stmt.type === 'ImportDeclaration') {
      continue;
    }
    if (stmt.type === 'ExportNamedDeclaration') {
      if (stmt.declaration) {
        recordTopLevelFn(stmt.declaration, (info) => {
          lastNamedFn = info;
        });
        out.push(stmt.declaration);
      }
      continue;
    }
    if (stmt.type === 'ExportDefaultDeclaration') {
      const decl = stmt.declaration;
      if (decl) {
        if (decl.type === 'FunctionDeclaration' || decl.type === 'ClassDeclaration') {
          if (!decl.id) {
            decl.id = { type: 'Identifier', name: '__galvanic_default' };
          }
          recordTopLevelFn(decl, (info) => {
            lastNamedFn = info;
          });
          out.push(decl);
        } else {
          out.push({
            type: 'VariableDeclaration',
            kind: 'const',
            declarations: [
              {
                type: 'VariableDeclarator',
                id: { type: 'Identifier', name: '__galvanic_default' },
                init: decl,
              },
            ],
          });
        }
      }
      continue;
    }

    recordTopLevelFn(stmt, (info) => {
      lastNamedFn = info;
    });

    if (stmt.type === 'ExpressionStatement' || stmt.type === 'ReturnStatement') {
      hasTopLevelCall = true;
    }
    if (stmt.type === 'VariableDeclaration' && Array.isArray(stmt.declarations)) {
      for (const d of stmt.declarations) {
        if (
          d.init &&
          d.init.type !== 'ArrowFunctionExpression' &&
          d.init.type !== 'FunctionExpression' &&
          d.init.type !== 'Literal'
        ) {
          if (containsCallExpression(d.init)) {
            hasTopLevelCall = true;
          }
        }
      }
    }

    out.push(stmt);
  }

  return { body: out, hasTopLevelCall, lastNamedFn };
}

function recordTopLevelFn(
  stmt: MutableAstNode,
  onFound: (info: { name: string; paramCount: number }) => void,
): void {
  if (stmt.type === 'FunctionDeclaration' && stmt.id?.name) {
    const params = Array.isArray(stmt.params) ? stmt.params.length : 0;
    onFound({ name: stmt.id.name, paramCount: params });
  } else if (stmt.type === 'VariableDeclaration' && Array.isArray(stmt.declarations)) {
    for (const d of stmt.declarations) {
      if (
        d.id?.name &&
        d.init &&
        (d.init.type === 'ArrowFunctionExpression' || d.init.type === 'FunctionExpression')
      ) {
        const params = Array.isArray(d.init.params) ? d.init.params.length : 0;
        onFound({ name: d.id.name, paramCount: params });
      }
    }
  }
}

function containsCallExpression(node: MutableAstNode | null | undefined): boolean {
  if (!node || typeof node !== 'object') return false;
  if (node.type === 'CallExpression' || node.type === 'NewExpression') return true;
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end') continue;
    const val = node[key];
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item === 'object' && containsCallExpression(item as MutableAstNode)) return true;
      }
    } else if (val && typeof val === 'object' && containsCallExpression(val as MutableAstNode)) {
      return true;
    }
  }
  return false;
}

/**
 * Rewrites AST with lossless enter/exit function probes and loop heat/watchdog counters.
 * Preserves 100% evaluation semantics (Object.is return value equivalence — Property 4),
 * aligns Class MethodDefinition & Object Property IDs with staticAutopsy.ts,
 * and captures trailing `const ans = fn(...)` values automatically.
 */
export function instrumentProgramAst(
  rawAst: acorn.Program,
  explicitInvocationExpr?: string,
): InstrumentedBundle {
  const root = cloneAst(rawAst) as unknown as MutableAstNode;
  const rawBody = Array.isArray(root.body) ? root.body : [];
  const normalized = normalizeModuleDeclarations(rawBody);
  root.body = normalized.body;

  function transformChildren(node: MutableAstNode, currentFnName?: string): void {
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === 'object' && 'type' in (item as object)) {
            visitNode(item as MutableAstNode, currentFnName);
          }
        }
      } else if (val && typeof val === 'object' && 'type' in (val as object)) {
        visitNode(val as MutableAstNode, currentFnName);
      }
    }
  }

  function visitNode(node: MutableAstNode, hintedName?: string): void {
    if (!node || typeof node !== 'object') return;

    if (node.type === 'VariableDeclarator' && node.id?.name && node.init) {
      if (node.init.type === 'ArrowFunctionExpression' || node.init.type === 'FunctionExpression') {
        visitFunctionNode(node.init, node.id.name);
        return;
      }
    }

    // Align ES6 Class MethodDefinition IDs (`fn_<methodName>_L<valLine>`) with staticAutopsy.ts
    if (node.type === 'MethodDefinition' && node.value) {
      const mName =
        node.key?.name || (node.key?.value !== undefined ? String(node.key.value) : 'method');
      visitFunctionNode(node.value, mName, node.kind === 'constructor');
      return;
    }

    // Align Object Literal Method / Function Property IDs (`fn_<propName>_L<valLine>`) with staticAutopsy.ts
    if (
      node.type === 'Property' &&
      node.value &&
      (node.value.type === 'FunctionExpression' || node.value.type === 'ArrowFunctionExpression')
    ) {
      const pName =
        node.key?.name || (node.key?.value !== undefined ? String(node.key.value) : 'prop_fn');
      visitFunctionNode(node.value, pName, false);
      return;
    }

    if (
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression' ||
      node.type === 'ArrowFunctionExpression'
    ) {
      visitFunctionNode(node, hintedName, false);
      return;
    }

    if (
      node.type === 'ForStatement' ||
      node.type === 'ForInStatement' ||
      node.type === 'ForOfStatement' ||
      node.type === 'WhileStatement' ||
      node.type === 'DoWhileStatement'
    ) {
      transformChildren(node, hintedName);
      const line = node.loc?.start.line ?? 1;
      const loopTargetId = hintedName ?? `loop_L${line}`;
      const loopProbe = parseHelperStmt(`__g_loop(${JSON.stringify(loopTargetId)}, ${line});`);
      const bodyNode = node.body as MutableAstNode;
      if (bodyNode && bodyNode.type === 'BlockStatement' && Array.isArray(bodyNode.body)) {
        bodyNode.body.unshift(loopProbe);
      } else if (bodyNode) {
        node.body = {
          type: 'BlockStatement',
          body: [loopProbe, bodyNode],
        };
      }
      return;
    }

    transformChildren(node, hintedName);
  }

  function visitFunctionNode(
    fnNode: MutableAstNode,
    hintedName?: string,
    _isClassConstructor = false,
  ): void {
    const line = fnNode.loc?.start.line ?? 1;
    const rawName = fnNode.id?.name || hintedName || `anon_L${line}`;
    const nodeId = `fn_${rawName.replace(/[^a-zA-Z0-9_]/g, '_')}_L${line}`;

    if (Array.isArray(fnNode.params)) {
      for (const p of fnNode.params) {
        visitNode(p as MutableAstNode, nodeId);
      }
    }
    if (fnNode.body && typeof fnNode.body === 'object') {
      visitNode(fnNode.body as MutableAstNode, nodeId);
    }

    const enterStmt = parseHelperStmt(`__g_probe(${JSON.stringify(nodeId)}, "ENTER_NODE", ${line});`);
    const exitStmt = parseHelperStmt(`__g_probe(${JSON.stringify(nodeId)}, "EXIT_NODE", ${line});`);

    const currentBody = fnNode.body as MutableAstNode;

    // Wrap ALL function forms (including generators & constructors) in try/finally
    // so early `return`, `throw`, or iterator `.return()` always emits balanced EXIT_NODE!
    let innerStatements: MutableAstNode[];
    if (fnNode.expression === true || currentBody.type !== 'BlockStatement') {
      fnNode.expression = false;
      innerStatements = [
        {
          type: 'ReturnStatement',
          argument: currentBody,
        },
      ];
    } else {
      innerStatements = Array.isArray(currentBody.body) ? currentBody.body : [];
    }

    fnNode.body = {
      type: 'BlockStatement',
      body: [
        enterStmt,
        {
          type: 'TryStatement',
          block: {
            type: 'BlockStatement',
            body: innerStatements,
          },
          handler: null,
          finalizer: {
            type: 'BlockStatement',
            body: [exitStmt],
          },
        },
      ],
    };
  }

  for (const stmt of root.body as MutableAstNode[]) {
    visitNode(stmt);
  }

  const bodyArr = root.body as MutableAstNode[];
  let hasInvoke = normalized.hasTopLevelCall;

  if (explicitInvocationExpr) {
    const invokeStmt = parseHelperStmt(`return (${explicitInvocationExpr});`);
    bodyArr.push(invokeStmt);
    hasInvoke = true;
  } else if (hasInvoke && bodyArr.length > 0) {
    const last = bodyArr[bodyArr.length - 1];
    if (last.type === 'ExpressionStatement' && last.expression && typeof last.expression === 'object') {
      bodyArr[bodyArr.length - 1] = {
        type: 'ReturnStatement',
        argument: last.expression as MutableAstNode,
      };
    } else if (last.type === 'VariableDeclaration') {
      const retStmt = buildTrailingVarReturnStmt(last);
      if (retStmt) bodyArr.push(retStmt);
    }
  } else if (normalized.lastNamedFn) {
    const defaultArgs = buildHeuristicArgs(normalized.lastNamedFn.paramCount);
    const autoCall = parseHelperStmt(`return ${normalized.lastNamedFn.name}(${defaultArgs});`);
    bodyArr.push(autoCall);
    hasInvoke = true;
  } else {
    bodyArr.unshift(parseHelperStmt(`__g_probe("fn_module_script_L1", "ENTER_NODE", 1);`));
    bodyArr.push(parseHelperStmt(`__g_probe("fn_module_script_L1", "EXIT_NODE", 1);`));
    if (bodyArr.length >= 2) {
      const penultimate = bodyArr[bodyArr.length - 2];
      const retStmt = buildTrailingVarReturnStmt(penultimate);
      if (retStmt) bodyArr.push(retStmt);
    }
  }

  const runnableScript = generate(root as unknown as acorn.Node);
  return { runnableScript, hasTopLevelInvocation: hasInvoke };
}

function buildHeuristicArgs(paramCount: number): string {
  if (paramCount <= 0) return '';
  const samplePool = ['8', '5', '[4, 2, 7, 2, 9]', '{ active: true, tier: 2, amount: 120 }'];
  const picked: string[] = [];
  for (let i = 0; i < paramCount; i++) {
    picked.push(samplePool[i % samplePool.length]);
  }
  return picked.join(', ');
}

export function purifyCodeAst(rawSource: string): string {
  const stripped = stripTypeScriptSafe(rawSource);
  if (stripped.syntaxError) return rawSource;

  let ast: acorn.Program;
  try {
    ast = acorn.parse(stripped.code, {
      ecmaVersion: 'latest',
      sourceType: 'module',
      locations: true,
    });
  } catch {
    return rawSource;
  }

  const root = cloneAst(ast) as unknown as MutableAstNode;

  function cleanStatementList(stmts: MutableAstNode[]): MutableAstNode[] {
    const result: MutableAstNode[] = [];
    for (const stmt of stmts) {
      purifyNode(stmt);
      if (
        stmt.type === 'IfStatement' &&
        stmt.alternate &&
        endsWithUnconditionalReturnOrThrow(stmt.consequent as MutableAstNode)
      ) {
        const alt = stmt.alternate as MutableAstNode;
        stmt.alternate = null;
        result.push(stmt);
        const lifted = alt.type === 'BlockStatement' && Array.isArray(alt.body) ? alt.body : [alt];
        for (const liftedStmt of cleanStatementList(lifted)) {
          result.push(liftedStmt);
          if (UNCONDITIONAL_TERMINATORS.has(liftedStmt.type)) {
            return result;
          }
        }
        continue;
      }

      result.push(stmt);
      if (UNCONDITIONAL_TERMINATORS.has(stmt.type)) {
        break;
      }
    }
    return result;
  }

  function endsWithUnconditionalReturnOrThrow(node: MutableAstNode | undefined): boolean {
    if (!node) return false;
    if (node.type === 'ReturnStatement' || node.type === 'ThrowStatement') return true;
    if (node.type === 'BlockStatement' && Array.isArray(node.body) && node.body.length > 0) {
      const last = node.body[node.body.length - 1];
      return last.type === 'ReturnStatement' || last.type === 'ThrowStatement';
    }
    return false;
  }

  function purifyNode(node: MutableAstNode | null | undefined): void {
    if (!node || typeof node !== 'object') return;
    if (node.type === 'Program' || node.type === 'BlockStatement') {
      if (Array.isArray(node.body)) {
        node.body = cleanStatementList(node.body);
      }
      return;
    }
    if (node.type === 'SwitchCase' && Array.isArray(node.consequent)) {
      node.consequent = cleanStatementList(node.consequent);
      return;
    }
    for (const key of Object.keys(node)) {
      if (key === 'loc' || key === 'start' || key === 'end' || key === 'type') continue;
      const val = node[key];
      if (Array.isArray(val)) {
        for (const item of val) {
          if (item && typeof item === 'object') purifyNode(item as MutableAstNode);
        }
      } else if (val && typeof val === 'object') {
        purifyNode(val as MutableAstNode);
      }
    }
  }

  purifyNode(root);
  return generate(root as unknown as acorn.Node);
}
