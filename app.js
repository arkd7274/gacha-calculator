(function () {
  'use strict';

  const { PRESETS, sanitizeRules, calculateForward, calculateDualUpForward, calculateReverse } =
    window.GachaCalc;

  const $ = (id) => document.getElementById(id);

  let activePresetId = 'arknights_standard';
  let activeForwardMode = 'single'; // 'single' | 'dual'
  let activeConvType = 'arknights'; // 'arknights' | 'gbf' | 'generic'
  let lastConvertedPulls = 0;
  let lastForwardResult = null;

  function fmtPct(val, digits = 2) {
    if (!Number.isFinite(val)) return '--';
    const pct = val * 100;
    if (pct > 0 && pct < 0.01) {
      return pct.toFixed(4) + '%';
    }
    return pct.toFixed(digits) + '%';
  }

  function readRulesFromUI() {
    return {
      baseRate: (parseFloat($('baseRate').value) || 0) / 100,
      upRate: (parseFloat($('upRate').value) || 0) / 100,
      softPityStart: parseInt($('softPityStart').value, 10) || 0,
      softPityStep: (parseFloat($('softPityStep').value) || 0) / 100,
      hardPity: parseInt($('hardPity').value, 10) || 0,
      sparkPulls: parseInt($('sparkPulls').value, 10) || 0,
      firstUpPityPulls: parseInt($('firstUpPityPulls').value, 10) || 0,
      firstUpHardPulls: parseInt($('firstUpHardPulls').value, 10) || 0,
      hasGuarantee: $('hasGuarantee').checked
    };
  }

  function applyPreset(presetId) {
    const preset = PRESETS[presetId];
    if (!preset) return;
    activePresetId = presetId;

    $('baseRate').value = +(preset.baseRate * 100).toFixed(4);
    $('upRate').value = +(preset.upRate * 100).toFixed(4);
    $('softPityStart').value = preset.softPityStart;
    $('softPityStep').value = +(preset.softPityStep * 100).toFixed(4);
    $('hardPity').value = preset.hardPity;
    $('sparkPulls').value = preset.sparkPulls;
    $('firstUpPityPulls').value = preset.firstUpPityPulls || 0;
    $('firstUpHardPulls').value = preset.firstUpHardPulls || 0;
    $('hasGuarantee').checked = preset.hasGuarantee;

    // Sync dual-UP rates and resource converter tab with preset
    if (preset.dualUpRateA && preset.dualUpRateB) {
      $('fwdDualRateA').value = +(preset.dualUpRateA * 100).toFixed(4);
      $('fwdDualRateB').value = +(preset.dualUpRateB * 100).toFixed(4);
    } else {
      const halfOrUp = Math.min(preset.upRate, 0.5);
      $('fwdDualRateA').value = +(halfOrUp * 100).toFixed(4);
      $('fwdDualRateB').value = +(halfOrUp * 100).toFixed(4);
    }

    if (presetId.startsWith('arknights')) {
      setConverterTab('arknights');
    } else if (presetId.startsWith('endfield')) {
      setConverterTab('endfield');
    } else if (presetId.startsWith('gbf')) {
      setConverterTab('gbf');
    } else {
      setConverterTab('generic');
    }

    // Suggest sensible default pull counts per pool type
    if (presetId === 'endfield_featured') {
      $('fwdPulls').value = 120;
      $('fwdQueryPull').value = 80;
      $('revPulls').value = 120;
    } else if (preset.sparkPulls >= 300) {
      $('fwdPulls').value = 300;
      $('fwdQueryPull').value = 100;
      $('revPulls').value = 300;
    } else if (presetId === 'arknights_standard') {
      $('fwdPulls').value = 100;
      $('fwdQueryPull').value = 50;
      $('revPulls').value = 100;
    }

    $('presetDesc').textContent = preset.description;
    $('ruleModeBadge').textContent = preset.name;

    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.id === presetId);
    });

    recalculateAll();
  }

  function markCustomPreset() {
    activePresetId = 'custom';
    $('ruleModeBadge').textContent = '自定义规则';
    $('presetDesc').textContent = '当前使用自定义卡池参数，改动后所有计算结果实时更新。';
    document.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.classList.remove('active');
    });
  }

  function renderRuleSummary(rawRules) {
    const rules = sanitizeRules(rawRules);
    const directSingleUp = rules.baseRate * rules.upRate;
    const parts = [];
    parts.push(`<div>基础单抽直出目标概率：<strong>${fmtPct(directSingleUp, 3)}</strong></div>`);

    const mechanics = [];
    if (rules.softPityStart > 0 && rules.softPityStep > 0) {
      mechanics.push(`第 ${rules.softPityStart} 抽起每抽 +${fmtPct(rules.softPityStep, 1)}`);
    }
    if (rules.hardPity > 0) {
      mechanics.push(`${rules.hardPity} 抽硬保底`);
    } else {
      mechanics.push('无保底计数');
    }
    if (rules.hasGuarantee) mechanics.push('大小保底');
    if (rules.firstUpPityPulls > 0) mechanics.push(`${rules.firstUpPityPulls} 抽首次定向保底`);
    if (rules.firstUpHardPulls > 0) mechanics.push(`第 ${rules.firstUpHardPulls} 抽首轮必出 UP`);
    if (rules.sparkPulls > 0) mechanics.push(`${rules.sparkPulls} 抽一井/信物`);

    parts.push(`<div>生效机制：<strong>${mechanics.join(' · ')}</strong></div>`);
    $('ruleSummary').innerHTML = parts.join('');

    // Toggle guarantee checkboxes visibility depending on rule & mode
    const showGuarantee = rules.hasGuarantee;
    $('fwdGuaranteeWrap').style.display = showGuarantee && activeForwardMode === 'single' ? '' : 'none';
    $('revGuaranteeWrap').style.display = showGuarantee ? '' : 'none';
    if (!showGuarantee) {
      $('fwdGuaranteed').checked = false;
      $('revGuaranteed').checked = false;
    }
  }

  function setForwardMode(mode) {
    activeForwardMode = mode === 'dual' ? 'dual' : 'single';
    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.fwdMode === activeForwardMode);
    });
    const isDual = activeForwardMode === 'dual';
    $('fwdTargetField').style.display = isDual ? 'none' : '';
    $('fwdDualAField').style.display = isDual ? '' : 'none';
    $('fwdDualBField').style.display = isDual ? '' : 'none';
    $('availTargetLabel').textContent = isDual ? '双 UP 全收集' : '达成目标';
    $('queryTargetLabel').textContent = isDual ? '抽双 UP 毕业的概率' : '抽出目标的概率';
    renderRuleSummary(readRulesFromUI());
    renderForward();
  }

  function setConverterTab(type) {
    activeConvType = type;
    document.querySelectorAll('.conv-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.conv === type);
    });
    ['arknights', 'endfield', 'gbf', 'generic'].forEach((id) => {
      $('conv-' + id).style.display = id === type ? '' : 'none';
    });
    updateConverter();
  }

  function updateConverter() {
    let totalPulls = 0;
    let remainderText = '';

    if (activeConvType === 'arknights') {
      const orundum = Math.max(0, parseInt($('convAkOrundum').value, 10) || 0);
      const prime = Math.max(0, parseInt($('convAkPrime').value, 10) || 0);
      const usePrime = $('convAkUsePrime').checked;
      const single = Math.max(0, parseInt($('convAkSingle').value, 10) || 0);
      const ten = Math.max(0, parseInt($('convAkTen').value, 10) || 0);

      const totalOrundum = orundum + (usePrime ? prime * 180 : 0);
      const fromOrundum = Math.floor(totalOrundum / 600);
      const rem = totalOrundum % 600;
      totalPulls = fromOrundum + single + ten * 10;
      remainderText = `（余 ${rem} 合成玉）`;
    } else if (activeConvType === 'endfield') {
      const jade = Math.max(0, parseInt($('convEfJade').value, 10) || 0);
      const single = Math.max(0, parseInt($('convEfSingle').value, 10) || 0);
      const ten = Math.max(0, parseInt($('convEfTen').value, 10) || 0);

      const fromJade = Math.floor(jade / 500);
      const rem = jade % 500;
      totalPulls = fromJade + single + ten * 10;
      remainderText = `（余 ${rem} 嵌晶玉）`;
    } else if (activeConvType === 'gbf') {
      const crystal = Math.max(0, parseInt($('convGbfCrystal').value, 10) || 0);
      const single = Math.max(0, parseInt($('convGbfSingle').value, 10) || 0);
      const ten = Math.max(0, parseInt($('convGbfTen').value, 10) || 0);

      const fromCrystal = Math.floor(crystal / 300);
      const rem = crystal % 300;
      totalPulls = fromCrystal + single + ten * 10;
      remainderText = `（余 ${rem} 宝晶石）`;
    } else {
      const currency = Math.max(0, parseInt($('convGenCurrency').value, 10) || 0);
      const cost = Math.max(1, parseInt($('convGenCost').value, 10) || 1);
      const single = Math.max(0, parseInt($('convGenSingle').value, 10) || 0);
      const ten = Math.max(0, parseInt($('convGenTen').value, 10) || 0);

      const fromCurrency = Math.floor(currency / cost);
      const rem = currency % cost;
      totalPulls = fromCurrency + single + ten * 10;
      remainderText = `（余 ${rem} 货币）`;
    }

    lastConvertedPulls = totalPulls;
    $('convResultText').innerHTML = `折合总抽数：<strong>${totalPulls} 抽</strong> <span style="color:var(--text-muted);font-size:0.8rem;">${remainderText}</span>`;
  }

  function renderForward() {
    const rawRules = readRulesFromUI();
    const availablePulls = Math.max(1, parseInt($('fwdPulls').value, 10) || 1);
    const targetCount = Math.max(1, Math.min(20, parseInt($('fwdTarget').value, 10) || 1));
    const currentPity = Math.max(0, parseInt($('fwdPity').value, 10) || 0);
    const isGuaranteed = $('fwdGuaranteed').checked;
    const queryPull = Math.max(1, parseInt($('fwdQueryPull').value, 10) || 1);

    let res;
    if (activeForwardMode === 'dual') {
      const upRateA = (parseFloat($('fwdDualRateA').value) || 0) / 100;
      const upRateB = (parseFloat($('fwdDualRateB').value) || 0) / 100;
      res = calculateDualUpForward(rawRules, {
        availablePulls,
        queryPull,
        currentPity,
        upRateA,
        upRateB
      });
    } else {
      res = calculateForward(rawRules, {
        availablePulls,
        queryPull,
        targetCount,
        currentPity,
        isGuaranteed
      });
    }
    lastForwardResult = res;

    // Update slider bounds
    const slider = $('fwdQuerySlider');
    slider.max = String(res.chartMaxPulls);
    slider.value = String(Math.min(queryPull, res.chartMaxPulls));

    // Card 1: Available pulls
    $('availPullLabel').textContent = String(res.availablePulls);
    const mainAvailProb = res.hasSpark ? res.availableProbSpark : res.availableProbRaw;
    $('availProbMain').textContent = fmtPct(mainAvailProb);
    $('availSparkBadge').style.display = res.hasSpark ? '' : 'none';

    const availSubLines = [];
    if (res.hasSpark) {
      const sparkCount = Math.floor(res.availablePulls / res.rules.sparkPulls);
      availSubLines.push(
        `<span>不计井（纯裸抽）达成概率：<strong>${fmtPct(res.availableProbRaw)}</strong></span>`
      );
      if (res.mode === 'dual') {
        availSubLines.push(
          `<span>当前可井 <strong>${sparkCount} 次</strong>（满 1 井只需裸抽出其一即可双毕业，满 2 井必双毕业）</span>`
        );
      } else {
        availSubLines.push(
          `<span>当前抽数可触发井兑换：<strong>${sparkCount} 次</strong>（每 ${res.rules.sparkPulls} 抽 1 井）</span>`
        );
      }
    } else {
      const missDesc = res.mode === 'dual' ? '未能收齐双 UP' : `未达成 ${res.targetCount} 个目标`;
      availSubLines.push(
        `<span>沉船（${missDesc}）概率：<strong>${fmtPct(1 - res.availableProbRaw)}</strong></span>`
      );
      const expText = res.expectedRaw.complete
        ? `${res.expectedRaw.value.toFixed(1)} 抽`
        : `>${res.expectedRaw.value.toFixed(0)} 抽`;
      availSubLines.push(`<span>达成目标平均期望：<strong>${expText}</strong></span>`);
    }
    $('availProbSub').innerHTML = availSubLines.join('');

    // Card 2: Specific XX pulls query
    const mainQueryProb = res.hasSpark ? res.queryProbSpark : res.queryProbRaw;
    $('queryProbMain').textContent = fmtPct(mainQueryProb);

    const querySubLines = [];
    if (res.hasSpark) {
      querySubLines.push(
        `<span>前 ${res.queryPull} 抽纯裸抽达成：<strong>${fmtPct(res.queryProbRaw)}</strong></span>`
      );
      querySubLines.push(
        `<span>恰好第 ${res.queryPull} 抽达成：<strong>${fmtPct(res.queryExactPullSpark, 3)}</strong>（裸抽 ${fmtPct(res.queryExactPullRaw, 3)}）</span>`
      );
    } else {
      querySubLines.push(
        `<span>恰好第 ${res.queryPull} 抽达成目标的概率：<strong>${fmtPct(res.queryExactPullRaw, 3)}</strong></span>`
      );
      querySubLines.push(
        `<span>拖动滑块或改数字可速查任意抽数</span>`
      );
    }
    $('queryProbSub').innerHTML = querySubLines.join('');

    // Percentile bar
    const expDisplay = res.hasSpark && res.expectedSpark
      ? (res.expectedSpark.complete ? `${res.expectedSpark.value.toFixed(1)}` : `>${res.expectedSpark.value.toFixed(0)}`)
      : (res.expectedRaw.complete ? `${res.expectedRaw.value.toFixed(1)}` : `>${res.expectedRaw.value.toFixed(0)}`);

    const pctHtml = [
      `<div class="pct-cell">
        <div class="pct-head">平均期望</div>
        <div class="pct-val">${expDisplay} 抽</div>
        <div class="pct-sub">${res.hasSpark ? `裸抽 ${res.expectedRaw.value.toFixed(0)} 抽` : '数学期望'}</div>
      </div>`
    ];

    res.percentiles.forEach((item) => {
      const label = `${Math.round(item.prob * 100)}% 把握`;
      const primaryVal = res.hasSpark ? item.pullsSpark : item.pullsRaw;
      const valText = primaryVal !== null ? `${primaryVal} 抽` : `>${res.rawCurve.length - 1} 抽`;
      const subText = res.hasSpark
        ? (item.pullsRaw !== null ? `裸抽 ${item.pullsRaw} 抽` : `裸抽 >${res.rawCurve.length - 1}`)
        : '累计抽数';
      pctHtml.push(`
        <div class="pct-cell">
          <div class="pct-head">${label}</div>
          <div class="pct-val">${valText}</div>
          <div class="pct-sub">${subText}</div>
        </div>
      `);
    });
    $('percentileBar').innerHTML = pctHtml.join('');

    renderForwardChart(res);
  }

  function renderForwardChart(res) {
    const svg = $('probChart');
    const W = 700;
    const H = 240;
    const padL = 44;
    const padR = 16;
    const padT = 14;
    const padB = 28;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxX = res.chartMaxPulls;

    const xOf = (pull) => padL + (pull / maxX) * plotW;
    const yOf = (prob) => padT + (1 - prob) * plotH;

    // Legend
    const legendItems = [];
    if (res.hasSpark) {
      legendItems.push(`<span class="legend-item"><i class="legend-dot" style="background:#34d399"></i>含井概率</span>`);
      legendItems.push(`<span class="legend-item"><i class="legend-dot" style="background:#4f8cff"></i>裸抽概率</span>`);
    } else {
      legendItems.push(`<span class="legend-item"><i class="legend-dot" style="background:#4f8cff"></i>累计达成概率</span>`);
    }
    legendItems.push(`<span class="legend-item"><i class="legend-dot" style="background:#fbbf24"></i>速查 (${res.queryPull}抽)</span>`);
    legendItems.push(`<span class="legend-item"><i class="legend-dot" style="background:#a78bfa"></i>现有 (${res.availablePulls}抽)</span>`);
    $('chartLegend').innerHTML = legendItems.join('');

    // Build sampled path for smooth SVG performance
    const step = Math.max(1, Math.floor(maxX / 300));
    const buildPath = (curve) => {
      let d = '';
      for (let x = 0; x <= maxX; x += step) {
        const px = xOf(x).toFixed(1);
        const py = yOf(curve[x]).toFixed(1);
        d += (x === 0 ? 'M' : 'L') + px + ',' + py;
      }
      if (maxX % step !== 0) {
        d += 'L' + xOf(maxX).toFixed(1) + ',' + yOf(curve[maxX]).toFixed(1);
      }
      return d;
    };

    const gridLines = [];
    [0, 0.25, 0.5, 0.75, 1].forEach((p) => {
      const y = yOf(p).toFixed(1);
      gridLines.push(`<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#2a3346" stroke-dasharray="3,3" />`);
      gridLines.push(`<text x="${padL - 6}" y="${Number(y) + 4}" text-anchor="end" fill="#93a1bc" font-size="11">${Math.round(p * 100)}%</text>`);
    });

    const xTicks = 5;
    for (let i = 0; i <= xTicks; i++) {
      const pull = Math.round((maxX * i) / xTicks);
      const x = xOf(pull).toFixed(1);
      gridLines.push(`<text x="${x}" y="${H - 8}" text-anchor="middle" fill="#93a1bc" font-size="11">${pull}</text>`);
    }

    const rawPath = buildPath(res.rawCurve);
    const sparkPath = res.hasSpark ? buildPath(res.sparkCurve) : '';

    // Marker lines for availablePulls and queryPull
    const markers = [];
    if (res.availablePulls <= maxX) {
      const ax = xOf(res.availablePulls).toFixed(1);
      markers.push(`<line x1="${ax}" y1="${padT}" x2="${ax}" y2="${H - padB}" stroke="#a78bfa" stroke-width="1.5" stroke-dasharray="4,3" />`);
    }
    if (res.queryPull <= maxX) {
      const qx = xOf(res.queryPull).toFixed(1);
      const qy = yOf(res.hasSpark ? res.queryProbSpark : res.queryProbRaw).toFixed(1);
      markers.push(`<line x1="${qx}" y1="${padT}" x2="${qx}" y2="${H - padB}" stroke="#fbbf24" stroke-width="1.5" />`);
      markers.push(`<circle cx="${qx}" cy="${qy}" r="4.5" fill="#fbbf24" stroke="#0f1219" stroke-width="1.5" />`);
    }

    svg.innerHTML = `
      ${gridLines.join('')}
      <path d="${rawPath}" fill="none" stroke="#4f8cff" stroke-width="2.2" />
      ${sparkPath ? `<path d="${sparkPath}" fill="none" stroke="#34d399" stroke-width="2.2" />` : ''}
      ${markers.join('')}
      <line id="hoverGuide" x1="0" y1="${padT}" x2="0" y2="${H - padB}" stroke="#e8edf7" stroke-opacity="0.4" stroke-width="1" style="display:none;" />
    `;
  }

  function setupChartHover() {
    const svg = $('probChart');
    const tooltip = $('chartTooltip');
    const W = 700;
    const padL = 44;
    const padR = 16;
    const plotW = W - padL - padR;

    svg.addEventListener('mousemove', (e) => {
      if (!lastForwardResult) return;
      const rect = svg.getBoundingClientRect();
      const relX = ((e.clientX - rect.left) / rect.width) * W;
      const clampedX = Math.max(padL, Math.min(W - padR, relX));
      const ratio = (clampedX - padL) / plotW;
      const pull = Math.round(ratio * lastForwardResult.chartMaxPulls);

      const guide = $('hoverGuide');
      if (guide) {
        guide.setAttribute('x1', clampedX.toFixed(1));
        guide.setAttribute('x2', clampedX.toFixed(1));
        guide.style.display = '';
      }

      const rawP = lastForwardResult.rawCurve[pull];
      const sparkP = lastForwardResult.sparkCurve[pull];
      let html = `<div><strong>第 ${pull} 抽</strong></div>`;
      if (lastForwardResult.hasSpark) {
        html += `<div>含井达成：<strong>${fmtPct(sparkP)}</strong></div>`;
        html += `<div>裸抽达成：${fmtPct(rawP)}</div>`;
      } else {
        html += `<div>累计达成：<strong>${fmtPct(rawP)}</strong></div>`;
      }
      tooltip.innerHTML = html;
      tooltip.classList.add('visible');
    });

    svg.addEventListener('mouseleave', () => {
      const guide = $('hoverGuide');
      if (guide) guide.style.display = 'none';
      tooltip.classList.remove('visible');
    });
  }

  function renderReverse() {
    const rawRules = readRulesFromUI();
    const pulls = Math.max(1, parseInt($('revPulls').value, 10) || 1);
    const mode = $('revMode').value;
    const actualCount = Math.max(0, parseInt($('revActual').value, 10) || 0);
    const startPity = Math.max(0, parseInt($('revPity').value, 10) || 0);
    const startGuaranteed = $('revGuaranteed').checked;

    const res = calculateReverse(rawRules, {
      pulls,
      mode,
      actualCount,
      startPity,
      startGuaranteed
    });

    const unitName = mode === 'ssr' ? '个最高稀有度' : '个目标 UP';
    const banner = $('revVerdictBanner');
    banner.className = 'verdict-banner ' + res.verdictLevel;
    $('revVerdictTitle').textContent = res.verdict;

    if (actualCount === 0) {
      $('revVerdictDesc').textContent =
        `${pulls} 抽未出 ${unitName}，沉船概率为 ${fmtPct(res.exactProb)}（原本有 ${fmtPct(1 - res.exactProb)} 的概率至少出 1 个）。`;
    } else {
      $('revVerdictDesc').textContent =
        `${pulls} 抽出 ${actualCount} ${unitName}：全服约有 ${fmtPct(res.atLeastProb)} 的人能达到或超过这个出货数。`;
    }

    $('revExpectedVal').textContent = `${res.expectedCount.toFixed(2)} 个`;

    $('revAtLeast').textContent = fmtPct(res.atLeastProb);
    $('revAtLeastSub').textContent = `出货 ≥ ${actualCount} 个的概率（越小越欧）`;

    $('revAtMost').textContent = fmtPct(res.atMostProb);
    $('revAtMostSub').textContent = `出货 ≤ ${actualCount} 个的概率（越小越非）`;

    $('revExact').textContent = fmtPct(res.exactProb);
    $('revExactSub').textContent = `恰好出 ${actualCount} ${unitName} 的概率`;

    // Distribution bars
    const maxProb = Math.max(...res.distribution.map((d) => d.prob), 0.001);
    const rows = res.distribution.map((item) => {
      const label = item.isTail ? `≥ ${item.count} 个` : `${item.count} 个`;
      const isCurrent = item.isTail ? actualCount >= item.count : item.count === actualCount;
      const widthPct = ((item.prob / maxProb) * 100).toFixed(1);
      return `
        <div class="dist-row ${isCurrent ? 'current' : ''}">
          <div>${label}</div>
          <div class="dist-bar-bg">
            <div class="dist-bar-fill" style="width:${widthPct}%"></div>
          </div>
          <div class="dist-pct">${fmtPct(item.prob)}</div>
        </div>
      `;
    });
    $('revDistList').innerHTML = rows.join('');
  }

  function recalculateAll() {
    renderRuleSummary(readRulesFromUI());
    renderForward();
    renderReverse();
  }

  function init() {
    // Build preset buttons
    const presetBar = $('presetBar');
    Object.values(PRESETS).forEach((preset) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-btn';
      btn.dataset.id = preset.id;
      btn.textContent = preset.name;
      btn.addEventListener('click', () => applyPreset(preset.id));
      presetBar.appendChild(btn);
    });

    // Tab switching
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
        document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
        btn.classList.add('active');
        $('panel-' + btn.dataset.tab).classList.add('active');
      });
    });

    // Rule inputs -> mark custom & recalc
    [
      'baseRate',
      'upRate',
      'softPityStart',
      'softPityStep',
      'hardPity',
      'sparkPulls',
      'firstUpPityPulls',
      'firstUpHardPulls',
      'hasGuarantee'
    ].forEach((id) => {
      $(id).addEventListener('input', () => {
        markCustomPreset();
        recalculateAll();
      });
      $(id).addEventListener('change', () => {
        markCustomPreset();
        recalculateAll();
      });
    });

    // Forward inputs
    [
      'fwdPulls',
      'fwdTarget',
      'fwdPity',
      'fwdGuaranteed',
      'fwdQueryPull',
      'fwdDualRateA',
      'fwdDualRateB'
    ].forEach((id) => {
      $(id).addEventListener('input', renderForward);
      $(id).addEventListener('change', renderForward);
    });

    document.querySelectorAll('.mode-btn').forEach((btn) => {
      btn.addEventListener('click', () => setForwardMode(btn.dataset.fwdMode));
    });

    // Resource converter listeners
    document.querySelectorAll('.conv-tab').forEach((btn) => {
      btn.addEventListener('click', () => setConverterTab(btn.dataset.conv));
    });

    [
      'convAkOrundum',
      'convAkPrime',
      'convAkUsePrime',
      'convAkSingle',
      'convAkTen',
      'convEfJade',
      'convEfSingle',
      'convEfTen',
      'convGbfCrystal',
      'convGbfSingle',
      'convGbfTen',
      'convGenCurrency',
      'convGenCost',
      'convGenSingle',
      'convGenTen'
    ].forEach((id) => {
      $(id).addEventListener('input', updateConverter);
      $(id).addEventListener('change', updateConverter);
    });

    $('convApplyBtn').addEventListener('click', () => {
      const pulls = Math.max(1, Math.min(2000, lastConvertedPulls));
      $('fwdPulls').value = String(pulls);
      renderForward();
    });

    $('fwdQuerySlider').addEventListener('input', (e) => {
      $('fwdQueryPull').value = e.target.value;
      renderForward();
    });

    // Reverse inputs
    ['revPulls', 'revMode', 'revActual', 'revPity', 'revGuaranteed'].forEach((id) => {
      $(id).addEventListener('input', renderReverse);
      $(id).addEventListener('change', renderReverse);
    });

    setupChartHover();
    updateConverter();
    applyPreset(activePresetId);
  }

  init();
})();
