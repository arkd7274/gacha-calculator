(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.GachaCalc = factory();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const PRESETS = {
    arknights_standard: {
      id: 'arknights_standard',
      name: '明日方舟 · 标准单UP',
      description: '基础 2%，第 51 抽起每抽 +2%，99 抽硬保底，UP 占六星 50%，前 150 抽未出 UP 时下个六星必为 UP（仅一次）。',
      baseRate: 0.02,
      softPityStart: 51,
      softPityStep: 0.02,
      hardPity: 99,
      upRate: 0.5,
      hasGuarantee: false,
      firstUpPityPulls: 150,
      sparkPulls: 0
    },
    arknights_limited: {
      id: 'arknights_limited',
      name: '明日方舟 · 限定双UP（单限定）',
      description: '基础 2%，第 51 抽起每抽 +2%，99 抽硬保底，双 UP 各占六星 35%（合计 70%），300 抽可井换 1 个。',
      baseRate: 0.02,
      softPityStart: 51,
      softPityStep: 0.02,
      hardPity: 99,
      upRate: 0.35,
      dualUpRateA: 0.35,
      dualUpRateB: 0.35,
      hasGuarantee: false,
      firstUpPityPulls: 0,
      firstUpHardPulls: 0,
      sparkPulls: 300
    },
    endfield_featured: {
      id: 'endfield_featured',
      name: '终末地 · 特许寻访',
      description: '基础 0.8%，第 66 抽起每抽 +5%，80 抽小保底（50% UP），前 119 抽未出 UP 则第 120 抽直接必出（仅一次），每 240 抽送 1 个 UP 信物。',
      baseRate: 0.008,
      softPityStart: 66,
      softPityStep: 0.05,
      hardPity: 80,
      upRate: 0.5,
      hasGuarantee: false,
      firstUpPityPulls: 0,
      firstUpHardPulls: 120,
      sparkPulls: 240
    },
    gbf_fest: {
      id: 'gbf_fest',
      name: '碧蓝幻想 · 6%百六池（0.3%单UP）',
      description: '基础 SSR 6%，无保底递增，单 UP 占 SSR 5%（单抽综合 0.3%），300 抽可井换 1 个。',
      baseRate: 0.06,
      softPityStart: 0,
      softPityStep: 0,
      hardPity: 0,
      upRate: 0.05,
      hasGuarantee: false,
      firstUpPityPulls: 0,
      sparkPulls: 300
    },
    gbf_normal: {
      id: 'gbf_normal',
      name: '碧蓝幻想 · 3%普池（0.3%单UP）',
      description: '基础 SSR 3%，无保底递增，单 UP 占 SSR 10%（单抽综合 0.3%），300 抽可井换 1 个。',
      baseRate: 0.03,
      softPityStart: 0,
      softPityStep: 0,
      hardPity: 0,
      upRate: 0.1,
      hasGuarantee: false,
      firstUpPityPulls: 0,
      sparkPulls: 300
    },
    standard_5050: {
      id: 'standard_5050',
      name: '通用二游 · 大小保底',
      description: '基础 0.6%，第 74 抽起每抽 +6%，90 抽硬保底，50% 不歪，歪后下次出金必为 UP。',
      baseRate: 0.006,
      softPityStart: 74,
      softPityStep: 0.06,
      hardPity: 90,
      upRate: 0.5,
      hasGuarantee: true,
      firstUpPityPulls: 0,
      sparkPulls: 0
    },
    pure_random: {
      id: 'pure_random',
      name: '纯随机 · 无保底',
      description: '每抽独立概率，无软硬保底、无大小保底、无井，适合自定义基础概率测试。',
      baseRate: 0.01,
      softPityStart: 0,
      softPityStep: 0,
      hardPity: 0,
      upRate: 1.0,
      hasGuarantee: false,
      firstUpPityPulls: 0,
      sparkPulls: 0
    }
  };

  function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
  }

  function sanitizeRules(raw) {
    const baseRate = clamp(Number(raw.baseRate) || 0, 0.000001, 1);
    const softPityStart = Math.max(0, Math.floor(Number(raw.softPityStart) || 0));
    const softPityStep = clamp(Number(raw.softPityStep) || 0, 0, 1);
    let hardPity = Math.max(0, Math.floor(Number(raw.hardPity) || 0));
    const upRate = clamp(Number(raw.upRate) || 0, 0.000001, 1);
    const hasGuarantee = Boolean(raw.hasGuarantee);
    const firstUpPityPulls = Math.max(0, Math.floor(Number(raw.firstUpPityPulls) || 0));
    const firstUpHardPulls = Math.max(0, Math.floor(Number(raw.firstUpHardPulls) || 0));
    const sparkPulls = Math.max(0, Math.floor(Number(raw.sparkPulls) || 0));

    // If soft pity increases probability up to 100%, infer an effective hard pity cap
    let effectiveHardPity = hardPity;
    if (softPityStart > 0 && softPityStep > 0) {
      const stepsToOne = Math.ceil((1 - baseRate) / softPityStep);
      const reachedAt = softPityStart - 1 + stepsToOne;
      if (effectiveHardPity === 0 || reachedAt < effectiveHardPity) {
        effectiveHardPity = Math.max(1, reachedAt);
      }
    }

    // Limit state space to a safe ceiling for interactive performance
    if (effectiveHardPity > 500) {
      effectiveHardPity = 500;
    }

    return {
      baseRate,
      softPityStart,
      softPityStep,
      hardPity: effectiveHardPity,
      upRate,
      hasGuarantee,
      firstUpPityPulls,
      firstUpHardPulls,
      sparkPulls
    };
  }

  /**
   * Returns probability of hitting the highest rarity on the next pull,
   * given `pity` consecutive non-hits before this pull (0-indexed).
   */
  function getPullHitRate(rules, pity) {
    const pullIndex = pity + 1;
    if (rules.hardPity > 0 && pullIndex >= rules.hardPity) {
      return 1;
    }
    let rate = rules.baseRate;
    if (rules.softPityStart > 0 && rules.softPityStep > 0 && pullIndex >= rules.softPityStart) {
      rate += (pullIndex - rules.softPityStart + 1) * rules.softPityStep;
    }
    return clamp(rate, 0, 1);
  }

  /**
   * Computes exact distribution of target count after each pull using DP.
   * mode: 'up' (target UP item) or 'ssr' (any top-rarity hit).
   */
  function runExactDP(rawRules, options) {
    const rules = sanitizeRules(rawRules);
    const mode = options.mode === 'ssr' ? 'ssr' : 'up';
    const maxPulls = clamp(Math.floor(Number(options.maxPulls) || 0), 0, 3000);
    const maxCount = clamp(Math.floor(Number(options.maxCount) || 1), 1, 200);
    const hasPityState = rules.hardPity > 0;
    const pityStates = hasPityState ? rules.hardPity : 1;
    const startPity = hasPityState
      ? clamp(Math.floor(Number(options.currentPity) || 0), 0, pityStates - 1)
      : 0;

    const trackGuarantee = mode === 'up' && (rules.hasGuarantee || rules.firstUpPityPulls > 0);
    const gStates = trackGuarantee ? 2 : 1;
    const startGuaranteed = trackGuarantee && rules.hasGuarantee && options.isGuaranteed ? 1 : 0;

    const countStates = maxCount + 1; // 0 .. maxCount (maxCount absorbs >= maxCount)
    const stridePity = gStates * countStates;
    const totalStates = pityStates * stridePity;

    let curr = new Float64Array(totalStates);
    let next = new Float64Array(totalStates);

    const idx = (p, g, c) => p * stridePity + g * countStates + c;
    curr[idx(startPity, startGuaranteed, 0)] = 1;

    // Precompute hit rates per pity
    const hitRates = new Float64Array(pityStates);
    for (let p = 0; p < pityStates; p++) {
      hitRates[p] = getPullHitRate(rules, p);
    }

    const rawReachCurve = new Float64Array(maxPulls + 1);
    const sparkReachCurve = new Float64Array(maxPulls + 1);
    const distAtPull = {}; // Store distributions at requested checkpoints
    const expectedAtPull = {}; // Exact untruncated expected hit count at checkpoints
    const checkpoints = new Set(options.checkpoints || []);
    let cumulativeExpected = 0;

    const recordStep = (step) => {
      const counts = new Float64Array(countStates);
      for (let p = 0; p < pityStates; p++) {
        for (let g = 0; g < gStates; g++) {
          const base = p * stridePity + g * countStates;
          for (let c = 0; c < countStates; c++) {
            counts[c] += curr[base + c];
          }
        }
      }
      rawReachCurve[step] = counts[maxCount];

      // Spark bonus only applies in 'up' mode
      const sparkBonus =
        mode === 'up' && rules.sparkPulls > 0 ? Math.floor(step / rules.sparkPulls) : 0;
      const neededRaw = Math.max(0, maxCount - sparkBonus);
      let sparkProb = 0;
      for (let c = neededRaw; c < countStates; c++) {
        sparkProb += counts[c];
      }
      sparkReachCurve[step] = clamp(sparkProb, 0, 1);

      if (checkpoints.has(step)) {
        distAtPull[step] = counts;
        expectedAtPull[step] = cumulativeExpected;
      }
    };

    recordStep(0);

    for (let step = 1; step <= maxPulls; step++) {
      next.fill(0);
      const triggerFirstUpPity =
        mode === 'up' && rules.firstUpPityPulls > 0 && step === rules.firstUpPityPulls;
      const triggerFirstUpHard =
        mode === 'up' && rules.firstUpHardPulls > 0 && step === rules.firstUpHardPulls;

      for (let p = 0; p < pityStates; p++) {
        const hitRate = hitRates[p];
        const missRate = 1 - hitRate;
        const nextPityMiss = hasPityState ? Math.min(p + 1, pityStates - 1) : 0;

        for (let g = 0; g < gStates; g++) {
          const base = p * stridePity + g * countStates;
          for (let c = 0; c < countStates; c++) {
            const prob = curr[base + c];
            if (prob === 0) continue;

            // Direct first-UP hard guarantee on this exact pull (e.g. Endfield 120th pull)
            if (triggerFirstUpHard && c === 0) {
              cumulativeExpected += prob;
              const nextC = Math.min(1, maxCount);
              next[idx(0, 0, nextC)] += prob;
              continue;
            }

            // 1) Miss top rarity
            if (missRate > 0) {
              let nextG = g;
              if (triggerFirstUpPity && c === 0) {
                nextG = 1;
              }
              next[idx(nextPityMiss, nextG, c)] += prob * missRate;
            }

            // 2) Hit top rarity
            if (hitRate > 0) {
              const hitProb = prob * hitRate;
              if (mode === 'ssr') {
                cumulativeExpected += hitProb;
                const nextC = Math.min(c + 1, maxCount);
                next[idx(0, 0, nextC)] += hitProb;
              } else {
                const winRate = g === 1 ? 1 : rules.upRate;
                const loseRate = 1 - winRate;

                if (winRate > 0) {
                  cumulativeExpected += hitProb * winRate;
                  const nextC = Math.min(c + 1, maxCount);
                  next[idx(0, 0, nextC)] += hitProb * winRate;
                }
                if (loseRate > 0) {
                  let nextG = rules.hasGuarantee ? 1 : 0;
                  if (triggerFirstUpPity && c === 0) {
                    nextG = 1;
                  }
                  next[idx(0, nextG, c)] += hitProb * loseRate;
                }
              }
            }
          }
        }
      }

      const tmp = curr;
      curr = next;
      next = tmp;

      recordStep(step);
    }

    return {
      rules,
      maxPulls,
      maxCount,
      rawReachCurve,
      sparkReachCurve,
      distAtPull,
      expectedAtPull
    };
  }

  function findPercentile(curve, threshold) {
    for (let i = 0; i < curve.length; i++) {
      if (curve[i] >= threshold) {
        return i;
      }
    }
    return null;
  }

  function computeExpectedPulls(curve) {
    // E[X] = sum_{k=0}^{inf} (1 - F(k))
    let sum = 0;
    for (let k = 0; k < curve.length - 1; k++) {
      sum += Math.max(0, 1 - curve[k]);
    }
    return {
      value: sum,
      complete: curve[curve.length - 1] >= 0.9999
    };
  }

  function calculateForward(rawRules, params) {
    const rules = sanitizeRules(rawRules);
    const availablePulls = clamp(Math.floor(Number(params.availablePulls) || 0), 0, 2000);
    const queryPull = clamp(Math.floor(Number(params.queryPull) || 0), 0, 2000);
    const targetCount = clamp(Math.floor(Number(params.targetCount) || 1), 1, 20);
    const currentPity = Math.max(0, Math.floor(Number(params.currentPity) || 0));
    const isGuaranteed = Boolean(params.isGuaranteed);

    // Pick a simulation horizon large enough for percentiles & expected pulls
    const singleTargetRate = rules.baseRate * rules.upRate;
    const roughExpected = Math.ceil(targetCount / Math.max(singleTargetRate, 0.001));
    let horizon = Math.max(availablePulls, queryPull, 300, Math.min(2500, roughExpected * 3));
    if (rules.sparkPulls > 0) {
      horizon = Math.max(horizon, Math.min(2500, rules.sparkPulls * targetCount));
    }
    horizon = clamp(horizon, 100, 2500);

    const dp = runExactDP(rules, {
      mode: 'up',
      maxPulls: horizon,
      maxCount: targetCount,
      currentPity,
      isGuaranteed,
      checkpoints: [availablePulls, queryPull]
    });

    const useSpark = rules.sparkPulls > 0;
    const primaryCurve = useSpark ? dp.sparkReachCurve : dp.rawReachCurve;

    const availableProbRaw = dp.rawReachCurve[availablePulls];
    const availableProbSpark = dp.sparkReachCurve[availablePulls];

    const queryProbRaw = dp.rawReachCurve[queryPull];
    const queryProbSpark = dp.sparkReachCurve[queryPull];
    const queryExactPullRaw =
      queryPull === 0 ? 0 : Math.max(0, dp.rawReachCurve[queryPull] - dp.rawReachCurve[queryPull - 1]);
    const queryExactPullSpark =
      queryPull === 0
        ? 0
        : Math.max(0, dp.sparkReachCurve[queryPull] - dp.sparkReachCurve[queryPull - 1]);

    const percentiles = [0.5, 0.8, 0.9, 0.95, 0.99].map((p) => ({
      prob: p,
      pullsRaw: findPercentile(dp.rawReachCurve, p),
      pullsSpark: useSpark ? findPercentile(dp.sparkReachCurve, p) : null
    }));

    const expectedRaw = computeExpectedPulls(dp.rawReachCurve);
    const expectedSpark = useSpark ? computeExpectedPulls(dp.sparkReachCurve) : null;

    // Choose a sensible chart display range
    const p99 = findPercentile(primaryCurve, 0.99);
    const chartMaxPulls = clamp(
      Math.max(availablePulls, queryPull, p99 ? Math.ceil(p99 * 1.05) : Math.min(horizon, 600), 60),
      60,
      horizon
    );

    return {
      rules,
      mode: 'single',
      availablePulls,
      queryPull,
      targetCount,
      hasSpark: useSpark,
      availableProbRaw,
      availableProbSpark,
      queryProbRaw,
      queryProbSpark,
      queryExactPullRaw,
      queryExactPullSpark,
      percentiles,
      expectedRaw,
      expectedSpark,
      rawCurve: dp.rawReachCurve,
      sparkCurve: dp.sparkReachCurve,
      chartMaxPulls
    };
  }

  /**
   * Exact DP for collecting both UP targets (A and B, at least 1 each).
   * Mask states: 0 = none, 1 = only A, 2 = only B, 3 = both A and B.
   */
  function calculateDualUpForward(rawRules, params) {
    const rules = sanitizeRules(rawRules);
    const availablePulls = clamp(Math.floor(Number(params.availablePulls) || 0), 0, 2000);
    const queryPull = clamp(Math.floor(Number(params.queryPull) || 0), 0, 2000);
    const currentPity = Math.max(0, Math.floor(Number(params.currentPity) || 0));

    let upRateA = clamp(Number(params.upRateA) || rules.upRate, 0.000001, 1);
    let upRateB = clamp(Number(params.upRateB) || rules.upRate, 0.000001, 1);
    if (upRateA + upRateB > 1) {
      const total = upRateA + upRateB;
      upRateA /= total;
      upRateB /= total;
    }
    const offRate = Math.max(0, 1 - upRateA - upRateB);

    const minRate = Math.min(upRateA, upRateB);
    const roughExpected = Math.ceil(1.5 / Math.max(rules.baseRate * minRate, 0.001));
    let horizon = Math.max(availablePulls, queryPull, 300, Math.min(2500, roughExpected * 3));
    if (rules.sparkPulls > 0) {
      horizon = Math.max(horizon, Math.min(2500, rules.sparkPulls * 2));
    }
    horizon = clamp(horizon, 100, 2500);

    const hasPityState = rules.hardPity > 0;
    const pityStates = hasPityState ? rules.hardPity : 1;
    const startPity = hasPityState ? clamp(currentPity, 0, pityStates - 1) : 0;

    const maskStates = 4; // 0: none, 1: A, 2: B, 3: A+B
    const totalStates = pityStates * maskStates;
    let curr = new Float64Array(totalStates);
    let next = new Float64Array(totalStates);
    const idx = (p, m) => p * maskStates + m;
    curr[idx(startPity, 0)] = 1;

    const hitRates = new Float64Array(pityStates);
    for (let p = 0; p < pityStates; p++) {
      hitRates[p] = getPullHitRate(rules, p);
    }

    const rawCurve = new Float64Array(horizon + 1);
    const sparkCurve = new Float64Array(horizon + 1);

    const recordStep = (step) => {
      let m0 = 0;
      let m1 = 0;
      let m2 = 0;
      let m3 = 0;
      for (let p = 0; p < pityStates; p++) {
        const base = p * maskStates;
        m0 += curr[base];
        m1 += curr[base + 1];
        m2 += curr[base + 2];
        m3 += curr[base + 3];
      }
      rawCurve[step] = clamp(m3, 0, 1);

      const sparks = rules.sparkPulls > 0 ? Math.floor(step / rules.sparkPulls) : 0;
      if (sparks >= 2) {
        sparkCurve[step] = 1;
      } else if (sparks === 1) {
        sparkCurve[step] = clamp(m1 + m2 + m3, 0, 1);
      } else {
        sparkCurve[step] = rawCurve[step];
      }
    };

    recordStep(0);

    for (let step = 1; step <= horizon; step++) {
      next.fill(0);
      for (let p = 0; p < pityStates; p++) {
        const hitRate = hitRates[p];
        const missRate = 1 - hitRate;
        const nextPityMiss = hasPityState ? Math.min(p + 1, pityStates - 1) : 0;
        const base = p * maskStates;

        for (let m = 0; m < maskStates; m++) {
          const prob = curr[base + m];
          if (prob === 0) continue;

          if (missRate > 0) {
            next[idx(nextPityMiss, m)] += prob * missRate;
          }
          if (hitRate > 0) {
            const hitProb = prob * hitRate;
            if (upRateA > 0) next[idx(0, m | 1)] += hitProb * upRateA;
            if (upRateB > 0) next[idx(0, m | 2)] += hitProb * upRateB;
            if (offRate > 0) next[idx(0, m)] += hitProb * offRate;
          }
        }
      }

      const tmp = curr;
      curr = next;
      next = tmp;
      recordStep(step);
    }

    const useSpark = rules.sparkPulls > 0;
    const primaryCurve = useSpark ? sparkCurve : rawCurve;

    const availableProbRaw = rawCurve[availablePulls];
    const availableProbSpark = sparkCurve[availablePulls];
    const queryProbRaw = rawCurve[queryPull];
    const queryProbSpark = sparkCurve[queryPull];
    const queryExactPullRaw =
      queryPull === 0 ? 0 : Math.max(0, rawCurve[queryPull] - rawCurve[queryPull - 1]);
    const queryExactPullSpark =
      queryPull === 0 ? 0 : Math.max(0, sparkCurve[queryPull] - sparkCurve[queryPull - 1]);

    const percentiles = [0.5, 0.8, 0.9, 0.95, 0.99].map((p) => ({
      prob: p,
      pullsRaw: findPercentile(rawCurve, p),
      pullsSpark: useSpark ? findPercentile(sparkCurve, p) : null
    }));

    const expectedRaw = computeExpectedPulls(rawCurve);
    const expectedSpark = useSpark ? computeExpectedPulls(sparkCurve) : null;

    const p99 = findPercentile(primaryCurve, 0.99);
    const chartMaxPulls = clamp(
      Math.max(availablePulls, queryPull, p99 ? Math.ceil(p99 * 1.05) : Math.min(horizon, 600), 60),
      60,
      horizon
    );

    return {
      rules,
      mode: 'dual',
      upRateA,
      upRateB,
      availablePulls,
      queryPull,
      targetCount: 2,
      hasSpark: useSpark,
      availableProbRaw,
      availableProbSpark,
      queryProbRaw,
      queryProbSpark,
      queryExactPullRaw,
      queryExactPullSpark,
      percentiles,
      expectedRaw,
      expectedSpark,
      rawCurve,
      sparkCurve,
      chartMaxPulls
    };
  }

  function calculateReverse(rawRules, params) {
    const rules = sanitizeRules(rawRules);
    const pulls = clamp(Math.floor(Number(params.pulls) || 0), 1, 2000);
    const actualCount = clamp(Math.floor(Number(params.actualCount) || 0), 0, 150);
    const mode = params.mode === 'ssr' ? 'ssr' : 'up';
    const startPity = Math.max(0, Math.floor(Number(params.startPity) || 0));
    const startGuaranteed = Boolean(params.startGuaranteed);

    // Estimate a wide enough tail bucket so distribution isn't truncated prematurely
    const roughRate = mode === 'ssr' ? Math.max(rules.baseRate, rules.hardPity > 0 ? 1 / rules.hardPity : 0) : rules.baseRate * rules.upRate;
    const roughMean = pulls * Math.max(roughRate, 0.005);
    const roughMargin = Math.ceil(5 * Math.sqrt(Math.max(roughMean, 1)));
    const tailBucket = clamp(Math.max(actualCount + 6, Math.ceil(roughMean) + roughMargin, 12), 12, 180);

    const dp = runExactDP(rules, {
      mode,
      maxPulls: pulls,
      maxCount: tailBucket,
      currentPity: startPity,
      isGuaranteed: startGuaranteed,
      checkpoints: [pulls]
    });

    const dist = dp.distAtPull[pulls];
    const expectedCount = dp.expectedAtPull[pulls];

    let exactProb = actualCount < dist.length ? dist[actualCount] : 0;
    let atLeastProb = 0;
    let atMostProb = 0;

    for (let c = 0; c < dist.length; c++) {
      if (c >= actualCount) atLeastProb += dist[c];
      if (c <= actualCount) atMostProb += dist[c];
    }

    // Clamp floating point drift
    exactProb = clamp(exactProb, 0, 1);
    atLeastProb = clamp(atLeastProb, 0, 1);
    atMostProb = clamp(atMostProb, 0, 1);

    // Determine an intuitive verdict based on tail percentile
    // Using mid-percentile: P(X > actual) + 0.5 * P(X == actual)
    const strictlyBetter = clamp(atLeastProb - exactProb, 0, 1);
    const luckRankTop = clamp(strictlyBetter + 0.5 * exactProb, 0, 1); // smaller = luckier

    let verdict = '正常水平';
    let verdictLevel = 'normal';
    if (actualCount === 0 && atMostProb < 0.05) {
      verdict = '顶级非酋';
      verdictLevel = 'unlucky';
    } else if (luckRankTop <= 0.05) {
      verdict = '超级欧皇';
      verdictLevel = 'lucky';
    } else if (luckRankTop <= 0.2) {
      verdict = '手气很欧';
      verdictLevel = 'lucky';
    } else if (luckRankTop <= 0.4) {
      verdict = '偏欧一点';
      verdictLevel = 'good';
    } else if (luckRankTop <= 0.65) {
      verdict = '中规中矩';
      verdictLevel = 'normal';
    } else if (luckRankTop <= 0.85) {
      verdict = '稍微有点非';
      verdictLevel = 'warn';
    } else {
      verdict = '相当非酋';
      verdictLevel = 'unlucky';
    }

    // Trim trailing negligible bars for chart display
    let lastVisible = actualCount;
    for (let c = 0; c < dist.length; c++) {
      if (dist[c] >= 0.002) {
        lastVisible = Math.max(lastVisible, c);
      }
    }
    const distribution = [];
    for (let c = 0; c <= Math.min(lastVisible + 1, dist.length - 1); c++) {
      distribution.push({
        count: c,
        isTail: c === dist.length - 1,
        prob: dist[c]
      });
    }

    return {
      rules,
      mode,
      pulls,
      actualCount,
      exactProb,
      atLeastProb,
      atMostProb,
      strictlyBetter,
      expectedCount,
      verdict,
      verdictLevel,
      distribution
    };
  }

  return {
    PRESETS,
    sanitizeRules,
    getPullHitRate,
    calculateForward,
    calculateDualUpForward,
    calculateReverse
  };
});
