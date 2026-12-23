// 《连夜偷甘蔗》v12 3:4 Q版暗夜月光战绩海报（童话卡通甘蔗林背景 + 粗描边贴纸账单 + 精绘潮酷印章）
(function (global) {
  const NS = (global.StealCane = global.StealCane || {});

  function roundRectPath(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.arcTo(x + w, y, x + w, y + h, rr);
    ctx.arcTo(x + w, y + h, x, y + h, rr);
    ctx.arcTo(x, y + h, x, y, rr);
    ctx.arcTo(x, y, x + w, y, rr);
    ctx.closePath();
  }

  function drawCaneBundle(ctx, cx, cy, count, angle) {
    if (!count || count <= 0) return;
    const shown = Math.min(count, 9);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    for (let i = 0; i < shown; i++) {
      const ox = (i - (shown - 1) / 2) * 12;
      const isPurple = i % 3 === 1;
      const isGold = i % 5 === 2;
      // Q版粗描边外轮廓
      ctx.strokeStyle = '#151b30';
      ctx.lineWidth = 17;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ox, 92);
      ctx.lineTo(ox * 0.72, -94);
      ctx.stroke();

      ctx.strokeStyle = isGold ? '#ffcf5c' : isPurple ? '#a95cb0' : '#65d678';
      ctx.lineWidth = 11.5;
      ctx.beginPath();
      ctx.moveTo(ox, 92);
      ctx.lineTo(ox * 0.72, -94);
      ctx.stroke();

      ctx.strokeStyle = isGold ? '#fff6bd' : isPurple ? '#efc4f5' : '#d5f7b8';
      ctx.lineWidth = 3;
      [-45, 0, 45].forEach((ny) => {
        ctx.beginPath();
        ctx.moveTo(ox - 4.5, ny);
        ctx.lineTo(ox + 4.5, ny);
        ctx.stroke();
      });
    }
    ctx.strokeStyle = '#151b30';
    ctx.lineWidth = 9;
    [-46, -24, 0, 24, 48].forEach((lx) => {
      ctx.beginPath();
      ctx.moveTo(lx * 0.35, -90);
      ctx.quadraticCurveTo(lx, -138, lx * 1.4, -106);
      ctx.stroke();
    });
    ctx.strokeStyle = '#4ad172';
    ctx.lineWidth = 5;
    [-46, -24, 0, 24, 48].forEach((lx) => {
      ctx.beginPath();
      ctx.moveTo(lx * 0.35, -90);
      ctx.quadraticCurveTo(lx, -138, lx * 1.4, -106);
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawWrappedText(ctx, text, x, y, maxW, lineH, maxLines = 2) {
    let line = '';
    let lineCount = 0;
    for (let i = 0; i < text.length; i++) {
      const test = line + text[i];
      if (ctx.measureText(test).width > maxW && line.length > 0) {
        ctx.fillText(line, x, y + lineCount * lineH);
        line = text[i];
        lineCount++;
        if (lineCount >= maxLines - 1) {
          const rest = text.slice(i);
          ctx.fillText(rest.length > 26 ? `${rest.slice(0, 25)}…` : rest, x, y + lineCount * lineH);
          return;
        }
      } else {
        line = test;
      }
    }
    if (line) {
      ctx.fillText(line, x, y + lineCount * lineH);
    }
  }

  NS.renderSharePosterToCanvas = function (canvas, result, bgImg, charSheetImg, dogSheetImg, caughtSpriteImg) {
    const W = 720;
    const H = 960;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    const qFont = '"PingFang SC", "Hiragino Maru Gothic ProN", "YouYuan", sans-serif';

    ctx.fillStyle = '#151c36';
    ctx.fillRect(0, 0, W, H);

    if (bgImg && bgImg.complete && bgImg.naturalWidth > 0) {
      const scale = Math.max(W / bgImg.naturalWidth, H / bgImg.naturalHeight);
      const dw = bgImg.naturalWidth * scale;
      const dh = bgImg.naturalHeight * scale;
      ctx.drawImage(bgImg, (W - dw) / 2, (H - dh) / 2, dw, dh);
    }

    const profit = (result.netProfit || 0) >= 0;

    ctx.save();
    ctx.fillStyle = 'rgba(18, 22, 46, 0.52)';
    ctx.beginPath();
    ctx.ellipse(340, 650, 152, 36, 0, 0, Math.PI * 2);
    ctx.fill();

    if (result.totalCount > 0) {
      drawCaneBundle(ctx, 195, 515, result.totalCount, -0.74);
    }

    if (caughtSpriteImg && caughtSpriteImg.complete && caughtSpriteImg.naturalWidth > 0) {
      ctx.drawImage(caughtSpriteImg, 185, 348, 315, 315);
    } else if (charSheetImg && charSheetImg.complete && charSheetImg.naturalWidth > 0) {
      const sw = charSheetImg.naturalWidth / 4;
      const sh = charSheetImg.naturalHeight;
      ctx.drawImage(charSheetImg, 0, 0, sw, sh, 195, 365, 290, 290);
    }

    if (dogSheetImg && dogSheetImg.complete && dogSheetImg.naturalWidth > 0) {
      const sw = dogSheetImg.naturalWidth / 4;
      const sh = dogSheetImg.naturalHeight;
      ctx.drawImage(dogSheetImg, 3 * sw, 0, sw, sh, 478, 495, 172, 172);
    }
    ctx.restore();

    const topGrad = ctx.createLinearGradient(0, 0, 0, 240);
    topGrad.addColorStop(0, 'rgba(19, 25, 52, 0.92)');
    topGrad.addColorStop(0.68, 'rgba(19, 25, 52, 0.45)');
    topGrad.addColorStop(1, 'rgba(19, 25, 52, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, W, 240);

    const botGrad = ctx.createLinearGradient(0, H - 360, 0, H);
    botGrad.addColorStop(0, 'rgba(19, 25, 52, 0)');
    botGrad.addColorStop(0.32, 'rgba(19, 25, 52, 0.86)');
    botGrad.addColorStop(1, 'rgba(19, 25, 52, 0.97)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, H - 360, W, 360);

    // Q版双层圆角卡通外框
    ctx.strokeStyle = '#151b30';
    ctx.lineWidth = 10;
    roundRectPath(ctx, 18, 18, W - 36, H - 36, 30);
    ctx.stroke();
    ctx.strokeStyle = '#ffcf5c';
    ctx.lineWidth = 5;
    roundRectPath(ctx, 18, 18, W - 36, H - 36, 30);
    ctx.stroke();

    const title = NS.getTitleByResult(result.totalCount, result.netProfit || 0, result.caughtBy);

    // Q版果冻场次与门票贴纸胶囊
    ctx.fillStyle = '#151b30';
    roundRectPath(ctx, 42, 46, 272, 44, 22);
    ctx.fill();
    ctx.fillStyle = profit ? '#5ef2a8' : '#ffcf5c';
    ctx.strokeStyle = '#151b30';
    ctx.lineWidth = 4;
    roundRectPath(ctx, 42, 41, 272, 44, 22);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#151b30';
    ctx.font = `900 19px ${qFont}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const feeVal = result.entryFee || 38;
    const feeText = feeVal % 1 === 0 ? `${feeVal}` : feeVal.toFixed(1);
    ctx.fillText(`${result.stageName} · 门票¥${feeText}`, 42 + 136, 41 + 22);

    ctx.textAlign = 'left';
    ctx.font = `900 44px ${qFont}`;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#151b30';
    ctx.lineWidth = 8;
    ctx.strokeText(title, 44, 128);
    ctx.fillStyle = '#fff9e6';
    ctx.fillText(title, 44, 128);

    ctx.font = `800 21px ${qFont}`;
    ctx.strokeStyle = '#151b30';
    ctx.lineWidth = 5;
    const catcher = result.caughtBy === 'dog' ? `${result.bossName}的巡逻犬` : `${result.bossName}强光手电`;
    const subLine = `${result.charName}被${catcher}当场拿捏 · 战利品全归玩家`;
    ctx.strokeText(subLine, 44, 172);
    ctx.fillStyle = '#fff2be';
    ctx.fillText(subLine, 44, 172);

    // 右上角精绘潮酷漫画立体艺术字印章
    const stampImg = result.stampImg;
    if (stampImg && stampImg.complete && stampImg.naturalWidth > 0) {
      ctx.save();
      ctx.translate(W - 148, 134);
      ctx.rotate(profit ? -0.14 : 0.12);
      const sw = 248;
      const sh = sw * (stampImg.naturalHeight / stampImg.naturalWidth);
      ctx.shadowColor = profit ? 'rgba(255, 218, 110, 0.72)' : 'rgba(255, 108, 168, 0.65)';
      ctx.shadowBlur = 20;
      ctx.drawImage(stampImg, -sw / 2, -sh / 2, sw, sh);
      ctx.restore();
    }

    const cardX = 38;
    const cardY = H - 288;
    const cardW = W - 76;
    const cardH = 242;
    // Q版厚底阴影 + 奶油金粗框卡片
    ctx.fillStyle = '#0e1326';
    roundRectPath(ctx, cardX, cardY + 7, cardW, cardH, 26);
    ctx.fill();
    ctx.fillStyle = 'rgba(32, 42, 82, 0.96)';
    ctx.strokeStyle = '#ffcf5c';
    ctx.lineWidth = 4;
    roundRectPath(ctx, cardX, cardY, cardW, cardH, 26);
    ctx.fill();
    ctx.stroke();

    const net = result.netProfit || 0;
    const netStr = net >= 0 ? `+¥${net.toFixed(1)}` : `-¥${Math.abs(net).toFixed(1)}`;
    const cols = [
      { label: '共偷甘蔗', value: `${result.totalCount} 根`, accent: '#5ef2a8' },
      { label: '已偷总市价', value: `¥${(result.totalValue || 0).toFixed(1)}`, accent: '#fff1a8' },
      { label: net >= 0 ? '扣除门票净赚' : '扣除门票净亏', value: netStr, accent: net >= 0 ? '#5ef2a8' : '#ff7e6b' },
    ];

    cols.forEach((col, i) => {
      const cx = cardX + (cardW / 3) * i + cardW / 6;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#cfe0ff';
      ctx.font = `800 17px ${qFont}`;
      ctx.fillText(col.label, cx, cardY + 40);
      ctx.font = `900 34px ${qFont}`;
      ctx.strokeStyle = '#151b30';
      ctx.lineWidth = 5;
      ctx.strokeText(col.value, cx, cardY + 86);
      ctx.fillStyle = col.accent;
      ctx.fillText(col.value, cx, cardY + 86);
    });

    ctx.strokeStyle = 'rgba(255, 207, 92, 0.34)';
    ctx.lineWidth = 2.5;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(cardX + 26, cardY + 124);
    ctx.lineTo(cardX + cardW - 26, cardY + 124);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.textAlign = 'left';
    ctx.fillStyle = '#fff1a8';
    ctx.font = `800 20px ${qFont}`;
    drawWrappedText(ctx, `“${result.posterQuote}”`, cardX + 26, cardY + 154, cardW - 52, 28, 2);

    ctx.fillStyle = 'rgba(208, 224, 250, 0.85)';
    ctx.font = `700 16px ${qFont}`;
    const detailText = `${result.charName} · 青皮×${result.byType.green}  紫皮×${result.byType.purple}  黄金王×${result.byType.gold}  ·  连夜偷甘蔗`;
    ctx.fillText(detailText, cardX + 26, cardY + 218);

    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255, 241, 168, 0.92)';
    ctx.font = `800 16px ${qFont}`;
    ctx.fillText('小红书 🔍 搜索 连夜偷甘蔗', W / 2, H - 26);
  };
})(window);
