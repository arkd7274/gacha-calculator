const assert = require('assert');
const { PRESETS, calculateForward, calculateDualUpForward, calculateReverse } = require('./calculator.js');

function assertClose(actual, expected, eps = 1e-9, label = '') {
  assert(
    Math.abs(actual - expected) <= eps,
    `${label}: expected ${expected}, got ${actual} (diff ${Math.abs(actual - expected)})`
  );
}

// 1. GBF 6% Fest (0.3% single UP, 300 spark)
{
  const gbf = PRESETS.gbf_fest;
  const fwd = calculateForward(gbf, {
    availablePulls: 300,
    queryPull: 100,
    targetCount: 1,
    currentPity: 0,
    isGuaranteed: false
  });

  const expectedRaw300 = 1 - Math.pow(1 - 0.003, 300);
  const expectedRaw100 = 1 - Math.pow(1 - 0.003, 100);
  const expectedExact100 = Math.pow(1 - 0.003, 99) * 0.003;

  assertClose(fwd.availableProbRaw, expectedRaw300, 1e-9, 'GBF 300 raw prob');
  assertClose(fwd.availableProbSpark, 1.0, 1e-9, 'GBF 300 spark prob');
  assertClose(fwd.queryProbRaw, expectedRaw100, 1e-9, 'GBF 100 query prob');
  assertClose(fwd.queryExactPullRaw, expectedExact100, 1e-9, 'GBF exact 100th pull prob');

  const revSSR = calculateReverse(gbf, {
    pulls: 300,
    mode: 'ssr',
    actualCount: 18,
    startPity: 0,
    startGuaranteed: false
  });
  assertClose(revSSR.expectedCount, 18.0, 1e-6, 'GBF 300 pulls expected SSR count');
}

// 2. Arknights Standard Single UP (2%, soft pity 51 +2%, hard 99, 50% UP, 150-pull first UP guarantee)
{
  const ak = PRESETS.arknights_standard;
  const fwd = calculateForward(ak, {
    availablePulls: 249,
    queryPull: 150,
    targetCount: 1,
    currentPity: 0,
    isGuaranteed: false
  });

  // At pull 150, if still 0 UP, next 6-star is guaranteed UP, which must occur within 99 pulls (<= 249)
  assertClose(fwd.availableProbRaw, 1.0, 1e-9, 'Arknights 249 pulls guaranteed 1 UP');

  // Verify single 6-star expected pulls (~34.5946)
  const akSsrOnly = { ...ak, upRate: 1, firstUpPityPulls: 0 };
  const ssrFwd = calculateForward(akSsrOnly, {
    availablePulls: 99,
    queryPull: 50,
    targetCount: 1,
    currentPity: 0,
    isGuaranteed: false
  });
  assertClose(ssrFwd.availableProbRaw, 1.0, 1e-9, 'Arknights 99 pulls guaranteed 6-star');
  assertClose(ssrFwd.expectedRaw.value, 34.594571, 1e-4, 'Arknights expected pulls per 6-star');
}

// 3. Arknights Limited (35% single limited, 300 spark)
{
  const akLim = PRESETS.arknights_limited;
  const fwd = calculateForward(akLim, {
    availablePulls: 300,
    queryPull: 299,
    targetCount: 1,
    currentPity: 0,
    isGuaranteed: false
  });
  assertClose(fwd.availableProbSpark, 1.0, 1e-9, 'Arknights Limited 300 spark');
  assertClose(fwd.queryProbSpark, fwd.queryProbRaw, 1e-9, 'Arknights Limited 299 no spark yet');
}

// 4. Standard 50/50 guarantee (0.6%, soft 74 +6%, hard 90)
{
  const s5050 = PRESETS.standard_5050;
  const fwd180 = calculateForward(s5050, {
    availablePulls: 180,
    queryPull: 90,
    targetCount: 1,
    currentPity: 0,
    isGuaranteed: false
  });
  assertClose(fwd180.availableProbRaw, 1.0, 1e-9, '50/50 180 pulls guaranteed');
  assert(fwd180.queryProbRaw > 0.5 && fwd180.queryProbRaw < 0.7, '50/50 90 pulls > 50% due to early double gold');

  const fwdGuar = calculateForward(s5050, {
    availablePulls: 90,
    queryPull: 90,
    targetCount: 1,
    currentPity: 0,
    isGuaranteed: true
  });
  assertClose(fwdGuar.availableProbRaw, 1.0, 1e-9, '50/50 guaranteed 90 pulls');
}

// 5. Dual-UP exact collection verification (inclusion-exclusion on GBF 6% + Arknights Limited)
{
  const gbf = PRESETS.gbf_fest;
  const dualGbf = calculateDualUpForward(gbf, {
    availablePulls: 300,
    queryPull: 600,
    currentPity: 0,
    upRateA: 0.05, // 0.3% per pull
    upRateB: 0.05  // 0.3% per pull
  });
  const pA = 0.003;
  const pB = 0.003;
  const expectedRaw300 =
    1 - Math.pow(1 - pA, 300) - Math.pow(1 - pB, 300) + Math.pow(1 - pA - pB, 300);
  const expectedSpark300 = 1 - Math.pow(1 - pA - pB, 300);

  assertClose(dualGbf.availableProbRaw, expectedRaw300, 1e-9, 'GBF dual-UP 300 raw prob');
  assertClose(dualGbf.availableProbSpark, expectedSpark300, 1e-9, 'GBF dual-UP 300 spark prob');
  assertClose(dualGbf.queryProbSpark, 1.0, 1e-9, 'GBF dual-UP 600 2-spark guaranteed');

  const akLim = PRESETS.arknights_limited;
  const dualAk = calculateDualUpForward(akLim, {
    availablePulls: 300,
    queryPull: 299,
    currentPity: 0,
    upRateA: 0.35,
    upRateB: 0.35
  });
  assert(dualAk.availableProbSpark > dualAk.availableProbRaw, 'Arknights dual-UP 300 spark > raw');
  assertClose(dualAk.queryProbSpark, dualAk.queryProbRaw, 1e-9, 'Arknights dual-UP 299 no spark');
}

console.log('All probability verification tests passed.');
