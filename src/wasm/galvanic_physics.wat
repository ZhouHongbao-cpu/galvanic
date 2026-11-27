(module
  (import "math" "log2" (func $log2 (param f64) (result f64)))
  (import "math" "sin" (func $sin (param f64) (result f64)))
  (import "math" "cos" (func $cos (param f64) (result f64)))

  (memory (export "memory") 1)
  (global $phase (mut f32) (f32.const 0.0))

  ;; Sanitize float and clamp strictly into [-0.88, +0.88]
  (func $clamp_coord (param $v f32) (result f32)
    (if (f32.ne (local.get $v) (local.get $v))
      (then (return (f32.const 0.0)))
    )
    (if (f32.lt (local.get $v) (f32.const -0.88))
      (then (return (f32.const -0.88)))
    )
    (if (f32.gt (local.get $v) (f32.const 0.88))
      (then (return (f32.const 0.88)))
    )
    (local.get $v)
  )

  ;; Sanitize velocity and clamp strictly into [-3.2, +3.2]
  (func $clamp_vel (param $v f32) (result f32)
    (if (f32.ne (local.get $v) (local.get $v))
      (then (return (f32.const 0.0)))
    )
    (if (f32.lt (local.get $v) (f32.const -3.2))
      (then (return (f32.const -3.2)))
    )
    (if (f32.gt (local.get $v) (f32.const 3.2))
      (then (return (f32.const 3.2)))
    )
    (local.get $v)
  )

  ;; Force-directed bio-organ physics step
  ;; Node table @ 0x0000: 64 * 24B [x, y, vx, vy, mass, pulse]
  ;; Edge table @ 0x0800 (2048): 128 * 12B [srcIdx:i32, dstIdx:i32, restLen:f32]
  (func (export "step_organ_layout")
    (param $nodeCount i32)
    (param $edgeCount i32)
    (param $dt f32)
    (param $agitation f32)

    (local $i i32)
    (local $j i32)
    (local $e i32)
    (local $ptrI i32)
    (local $ptrJ i32)
    (local $ptrE i32)
    (local $srcIdx i32)
    (local $dstIdx i32)
    (local $xi f32)
    (local $yi f32)
    (local $vxi f32)
    (local $vyi f32)
    (local $mass f32)
    (local $pulse f32)
    (local $xj f32)
    (local $yj f32)
    (local $dx f32)
    (local $dy f32)
    (local $distSq f32)
    (local $dist f32)
    (local $rep f32)
    (local $fx f32)
    (local $fy f32)
    (local $restLen f32)
    (local $stretch f32)
    (local $ux f32)
    (local $uy f32)
    (local $ang f64)

    (if (i32.le_s (local.get $nodeCount) (i32.const 0))
      (then (return))
    )
    (if (i32.gt_s (local.get $nodeCount) (i32.const 64))
      (then (local.set $nodeCount (i32.const 64)))
    )
    (if (i32.lt_s (local.get $edgeCount) (i32.const 0))
      (then (local.set $edgeCount (i32.const 0)))
    )
    (if (i32.gt_s (local.get $edgeCount) (i32.const 128))
      (then (local.set $edgeCount (i32.const 128)))
    )

    ;; Sanitize dt and agitation
    (if (f32.ne (local.get $dt) (local.get $dt))
      (then (local.set $dt (f32.const 0.016)))
    )
    (if (f32.lt (local.get $dt) (f32.const 0.0005))
      (then (local.set $dt (f32.const 0.0005)))
    )
    (if (f32.gt (local.get $dt) (f32.const 0.05))
      (then (local.set $dt (f32.const 0.05)))
    )
    (if (f32.ne (local.get $agitation) (local.get $agitation))
      (then (local.set $agitation (f32.const 0.0)))
    )
    (if (f32.lt (local.get $agitation) (f32.const 0.0))
      (then (local.set $agitation (f32.const 0.0)))
    )
    (if (f32.gt (local.get $agitation) (f32.const 1.0))
      (then (local.set $agitation (f32.const 1.0)))
    )

    (global.set $phase
      (f32.add (global.get $phase) (f32.mul (local.get $dt) (f32.const 6.2)))
    )
    (if (f32.gt (global.get $phase) (f32.const 6283.185))
      (then (global.set $phase (f32.sub (global.get $phase) (f32.const 6283.185))))
    )

    ;; Pass 1: Coulomb repulsion + centripetal containment + galvanic tremor
    (local.set $i (i32.const 0))
    (block $breakI
      (loop $loopI
        (br_if $breakI (i32.ge_s (local.get $i) (local.get $nodeCount)))
        (local.set $ptrI (i32.mul (local.get $i) (i32.const 24)))

        (local.set $xi (call $clamp_coord (f32.load (local.get $ptrI))))
        (local.set $yi (call $clamp_coord (f32.load (i32.add (local.get $ptrI) (i32.const 4)))))
        (local.set $vxi (call $clamp_vel (f32.load (i32.add (local.get $ptrI) (i32.const 8)))))
        (local.set $vyi (call $clamp_vel (f32.load (i32.add (local.get $ptrI) (i32.const 12)))))
        (local.set $mass (f32.load (i32.add (local.get $ptrI) (i32.const 16))))
        (if (i32.or (f32.ne (local.get $mass) (local.get $mass)) (f32.lt (local.get $mass) (f32.const 0.5)))
          (then (local.set $mass (f32.const 1.0)))
        )

        ;; Centripetal pull toward origin
        (local.set $fx (f32.mul (local.get $xi) (f32.const -1.35)))
        (local.set $fy (f32.mul (local.get $yi) (f32.const -1.35)))

        ;; Galvanic bio-electric tremor proportional to agitation
        (local.set $ang
          (f64.add
            (f64.promote_f32 (global.get $phase))
            (f64.mul (f64.convert_i32_s (local.get $i)) (f64.const 2.3999632))
          )
        )
        (local.set $fx
          (f32.add
            (local.get $fx)
            (f32.mul (local.get $agitation) (f32.mul (f32.const 0.55) (f32.demote_f64 (call $cos (local.get $ang)))))
          )
        )
        (local.set $fy
          (f32.add
            (local.get $fy)
            (f32.mul (local.get $agitation) (f32.mul (f32.const 0.55) (f32.demote_f64 (call $sin (f64.mul (local.get $ang) (f64.const 1.31))))))
          )
        )

        ;; Pairwise repulsion
        (local.set $j (i32.const 0))
        (block $breakJ
          (loop $loopJ
            (br_if $breakJ (i32.ge_s (local.get $j) (local.get $nodeCount)))
            (if (i32.ne (local.get $i) (local.get $j))
              (then
                (local.set $ptrJ (i32.mul (local.get $j) (i32.const 24)))
                (local.set $xj (call $clamp_coord (f32.load (local.get $ptrJ))))
                (local.set $yj (call $clamp_coord (f32.load (i32.add (local.get $ptrJ) (i32.const 4)))))
                (local.set $dx (f32.sub (local.get $xi) (local.get $xj)))
                (local.set $dy (f32.sub (local.get $yi) (local.get $yj)))

                (if (i32.and (f32.eq (local.get $dx) (f32.const 0.0)) (f32.eq (local.get $dy) (f32.const 0.0)))
                  (then
                    (local.set $dx (f32.const 0.012))
                    (local.set $dy (f32.mul (f32.convert_i32_s (i32.sub (local.get $i) (local.get $j))) (f32.const 0.005)))
                  )
                )

                (local.set $distSq
                  (f32.add (f32.mul (local.get $dx) (local.get $dx)) (f32.mul (local.get $dy) (local.get $dy)))
                )
                (if (f32.lt (local.get $distSq) (f32.const 0.0049))
                  (then (local.set $distSq (f32.const 0.0049)))
                )
                (local.set $rep (f32.div (f32.const 0.056) (local.get $distSq)))
                (local.set $fx (f32.add (local.get $fx) (f32.mul (local.get $dx) (local.get $rep))))
                (local.set $fy (f32.add (local.get $fy) (f32.mul (local.get $dy) (local.get $rep))))
              )
            )
            (local.set $j (i32.add (local.get $j) (i32.const 1)))
            (br $loopJ)
          )
        )

        (local.set $vxi (f32.add (local.get $vxi) (f32.mul (local.get $dt) (f32.div (local.get $fx) (local.get $mass)))))
        (local.set $vyi (f32.add (local.get $vyi) (f32.mul (local.get $dt) (f32.div (local.get $fy) (local.get $mass)))))

        (f32.store (local.get $ptrI) (local.get $xi))
        (f32.store (i32.add (local.get $ptrI) (i32.const 4)) (local.get $yi))
        (f32.store (i32.add (local.get $ptrI) (i32.const 8)) (local.get $vxi))
        (f32.store (i32.add (local.get $ptrI) (i32.const 12)) (local.get $vyi))

        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $loopI)
      )
    )

    ;; Pass 2: Hooke spring forces along synapse edges
    (local.set $e (i32.const 0))
    (block $breakE
      (loop $loopE
        (br_if $breakE (i32.ge_s (local.get $e) (local.get $edgeCount)))
        (local.set $ptrE (i32.add (i32.const 2048) (i32.mul (local.get $e) (i32.const 12))))
        (local.set $srcIdx (i32.load (local.get $ptrE)))
        (local.set $dstIdx (i32.load (i32.add (local.get $ptrE) (i32.const 4))))
        (local.set $restLen (f32.load (i32.add (local.get $ptrE) (i32.const 8))))
        (if (i32.or (f32.ne (local.get $restLen) (local.get $restLen)) (f32.lt (local.get $restLen) (f32.const 0.12)))
          (then (local.set $restLen (f32.const 0.28)))
        )

        (if
          (i32.and
            (i32.and (i32.ge_s (local.get $srcIdx) (i32.const 0)) (i32.lt_s (local.get $srcIdx) (local.get $nodeCount)))
            (i32.and
              (i32.and (i32.ge_s (local.get $dstIdx) (i32.const 0)) (i32.lt_s (local.get $dstIdx) (local.get $nodeCount)))
              (i32.ne (local.get $srcIdx) (local.get $dstIdx))
            )
          )
          (then
            (local.set $ptrI (i32.mul (local.get $srcIdx) (i32.const 24)))
            (local.set $ptrJ (i32.mul (local.get $dstIdx) (i32.const 24)))
            (local.set $dx (f32.sub (f32.load (local.get $ptrJ)) (f32.load (local.get $ptrI))))
            (local.set $dy
              (f32.sub
                (f32.load (i32.add (local.get $ptrJ) (i32.const 4)))
                (f32.load (i32.add (local.get $ptrI) (i32.const 4)))
              )
            )
            (local.set $distSq
              (f32.add (f32.mul (local.get $dx) (local.get $dx)) (f32.mul (local.get $dy) (local.get $dy)))
            )
            (if (f32.lt (local.get $distSq) (f32.const 0.0001))
              (then (local.set $distSq (f32.const 0.0001)))
            )
            (local.set $dist (f32.sqrt (local.get $distSq)))
            (local.set $stretch
              (f32.mul (f32.sub (local.get $dist) (local.get $restLen)) (f32.mul (f32.const 3.4) (local.get $dt)))
            )
            (local.set $ux (f32.div (local.get $dx) (local.get $dist)))
            (local.set $uy (f32.div (local.get $dy) (local.get $dist)))

            (f32.store
              (i32.add (local.get $ptrI) (i32.const 8))
              (f32.add (f32.load (i32.add (local.get $ptrI) (i32.const 8))) (f32.mul (local.get $ux) (local.get $stretch)))
            )
            (f32.store
              (i32.add (local.get $ptrI) (i32.const 12))
              (f32.add (f32.load (i32.add (local.get $ptrI) (i32.const 12))) (f32.mul (local.get $uy) (local.get $stretch)))
            )
            (f32.store
              (i32.add (local.get $ptrJ) (i32.const 8))
              (f32.sub (f32.load (i32.add (local.get $ptrJ) (i32.const 8))) (f32.mul (local.get $ux) (local.get $stretch)))
            )
            (f32.store
              (i32.add (local.get $ptrJ) (i32.const 12))
              (f32.sub (f32.load (i32.add (local.get $ptrJ) (i32.const 12))) (f32.mul (local.get $uy) (local.get $stretch)))
            )
          )
        )
        (local.set $e (i32.add (local.get $e) (i32.const 1)))
        (br $loopE)
      )
    )

    ;; Pass 3: Damped Euler integration & hard viewport clamp [-0.88, +0.88]
    (local.set $i (i32.const 0))
    (block $breakInt
      (loop $loopInt
        (br_if $breakInt (i32.ge_s (local.get $i) (local.get $nodeCount)))
        (local.set $ptrI (i32.mul (local.get $i) (i32.const 24)))
        (local.set $xi (f32.load (local.get $ptrI)))
        (local.set $yi (f32.load (i32.add (local.get $ptrI) (i32.const 4))))
        (local.set $vxi (call $clamp_vel (f32.mul (f32.load (i32.add (local.get $ptrI) (i32.const 8))) (f32.const 0.84))))
        (local.set $vyi (call $clamp_vel (f32.mul (f32.load (i32.add (local.get $ptrI) (i32.const 12))) (f32.const 0.84))))
        (local.set $pulse (f32.load (i32.add (local.get $ptrI) (i32.const 20))))

        (local.set $xi (call $clamp_coord (f32.add (local.get $xi) (f32.mul (local.get $vxi) (local.get $dt)))))
        (local.set $yi (call $clamp_coord (f32.add (local.get $yi) (f32.mul (local.get $vyi) (local.get $dt)))))

        (if (i32.or (f32.ne (local.get $pulse) (local.get $pulse)) (f32.lt (local.get $pulse) (f32.const 0.0)))
          (then (local.set $pulse (f32.const 0.0)))
          (else (local.set $pulse (f32.mul (local.get $pulse) (f32.const 0.92))))
        )
        (if (f32.gt (local.get $pulse) (f32.const 1.0))
          (then (local.set $pulse (f32.const 1.0)))
        )

        (f32.store (local.get $ptrI) (local.get $xi))
        (f32.store (i32.add (local.get $ptrI) (i32.const 4)) (local.get $yi))
        (f32.store (i32.add (local.get $ptrI) (i32.const 8)) (local.get $vxi))
        (f32.store (i32.add (local.get $ptrI) (i32.const 12)) (local.get $vyi))
        (f32.store (i32.add (local.get $ptrI) (i32.const 20)) (local.get $pulse))

        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $loopInt)
      )
    )
  )

  ;; Compute normalized Shannon entropy H = -sum(p_i * log2(p_i)) in bits
  (func (export "compute_shannon_entropy")
    (param $countsPtr i32)
    (param $bucketCount i32)
    (param $total i32)
    (result f32)

    (local $i i32)
    (local $c i32)
    (local $sum i32)
    (local $p f64)
    (local $totalF f64)
    (local $acc f64)

    (if (i32.le_s (local.get $bucketCount) (i32.const 1))
      (then (return (f32.const 0.0)))
    )
    (if (i32.gt_s (local.get $bucketCount) (i32.const 256))
      (then (local.set $bucketCount (i32.const 256)))
    )

    ;; Recompute exact positive sum to guarantee strict probability distribution sum(p_i) == 1
    (local.set $sum (i32.const 0))
    (local.set $i (i32.const 0))
    (block $breakSum
      (loop $loopSum
        (br_if $breakSum (i32.ge_s (local.get $i) (local.get $bucketCount)))
        (local.set $c
          (i32.load (i32.add (local.get $countsPtr) (i32.mul (local.get $i) (i32.const 4))))
        )
        (if (i32.gt_s (local.get $c) (i32.const 0))
          (then (local.set $sum (i32.add (local.get $sum) (local.get $c))))
        )
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $loopSum)
      )
    )

    (if (i32.le_s (local.get $sum) (i32.const 0))
      (then (return (f32.const 0.0)))
    )

    (local.set $totalF (f64.convert_i32_s (local.get $sum)))
    (local.set $acc (f64.const 0.0))
    (local.set $i (i32.const 0))
    (block $breakEnt
      (loop $loopEnt
        (br_if $breakEnt (i32.ge_s (local.get $i) (local.get $bucketCount)))
        (local.set $c
          (i32.load (i32.add (local.get $countsPtr) (i32.mul (local.get $i) (i32.const 4))))
        )
        (if (i32.gt_s (local.get $c) (i32.const 0))
          (then
            (local.set $p (f64.div (f64.convert_i32_s (local.get $c)) (local.get $totalF)))
            (local.set $acc
              (f64.sub (local.get $acc) (f64.mul (local.get $p) (call $log2 (local.get $p))))
            )
          )
        )
        (local.set $i (i32.add (local.get $i) (i32.const 1)))
        (br $loopEnt)
      )
    )

    (if (f64.lt (local.get $acc) (f64.const 0.0))
      (then (return (f32.const 0.0)))
    )
    (f32.demote_f64 (local.get $acc))
  )
)
