// HUD, Radar Minimap, Killfeed, Killmark & Scoreboard controller
export class GameHUD {
  constructor() {
    this.el = {
      hud: document.getElementById('hud'),
      radarCanvas: document.getElementById('radar-canvas'),
      radarMapName: document.getElementById('radar-map-name'),
      blueLabel: document.getElementById('blue-label'),
      redLabel: document.getElementById('red-label'),
      blueScore: document.getElementById('blue-score'),
      redScore: document.getElementById('red-score'),
      modeBadge: document.getElementById('hud-mode-badge'),
      timer: document.getElementById('match-timer'),
      goal: document.getElementById('match-goal'),
      killfeed: document.getElementById('killfeed'),
      centerBanner: document.getElementById('center-banner'),
      heroPrompt: document.getElementById('hero-prompt'),
      respawnOverlay: document.getElementById('respawn-overlay'),
      respawnKiller: document.getElementById('respawn-killer'),
      respawnCount: document.getElementById('respawn-count'),
      crosshair: document.getElementById('crosshair'),
      hitmarker: document.getElementById('hitmarker'),
      reloadWrap: document.getElementById('reload-bar-wrap'),
      reloadFill: document.getElementById('reload-bar-fill'),
      killmarkContainer: document.getElementById('killmark-container'),
      damageNumbers: document.getElementById('damage-numbers'),
      hpVal: document.getElementById('hp-value'),
      hpBar: document.getElementById('hp-bar'),
      armorVal: document.getElementById('armor-value'),
      armorBar: document.getElementById('armor-bar'),
      stance: document.getElementById('stance-indicator'),
      bhopBadge: document.getElementById('bhop-badge'),
      weaponTitle: document.getElementById('weapon-title'),
      ammoMag: document.getElementById('ammo-mag'),
      ammoRes: document.getElementById('ammo-res'),
      slotNames: [
        document.getElementById('slot-0-name'),
        document.getElementById('slot-1-name'),
        document.getElementById('slot-2-name'),
        document.getElementById('slot-3-name'),
        document.getElementById('slot-4-name'),
        document.getElementById('slot-5-name'),
      ],
      slots: Array.from(document.querySelectorAll('.w-slot')),
      scopeOverlay: document.getElementById('scope-overlay'),
      scopeZoomLabel: document.getElementById('scope-zoom-label'),
      damageOverlay: document.getElementById('damage-overlay'),
      flashOverlay: document.getElementById('flash-overlay'),
      heroAura: document.getElementById('hero-aura'),
      zombieVision: document.getElementById('zombie-vision'),
      damageDirWrap: document.getElementById('damage-dir-wrap'),
      spawnShieldBadge: document.getElementById('spawn-shield-badge'),
      quickBagBar: document.getElementById('quick-bag-bar'),
      pickupPrompt: document.getElementById('pickup-prompt'),
      c4StatusBar: document.getElementById('c4-status-bar'),
      c4ActionWrap: document.getElementById('c4-action-wrap'),
      c4ActionLabel: document.getElementById('c4-action-label'),
      c4ActionFill: document.getElementById('c4-action-fill'),
      fpsCounter: document.getElementById('fps-counter'),
      ultWrap: document.getElementById('ult-bar-wrap'),
      ultName: document.getElementById('ult-name'),
      ultPct: document.getElementById('ult-pct'),
      ultFill: document.getElementById('ult-fill'),
      scoreboardOverlay: document.getElementById('scoreboard-overlay'),
      sbTitle: document.getElementById('sb-title'),
      sbSub: document.getElementById('sb-sub'),
      sbColumns: document.getElementById('sb-columns'),
    };

    this.radarCtx = this.el.radarCanvas.getContext('2d');
    this.hitmarkerTimer = null;
    this.bannerTimer = null;
    this.damageFlash = 0;
    this.flashBlind = 0;
    this.showDamageNumbers = true;
    this.damageArcs = [];
  }

  setVisible(visible) {
    this.el.hud.classList.toggle('hidden', !visible);
    if (!visible) {
      this.setScope(false);
      this.setHeroPrompt(false);
      this.setRespawn(false);
      this.setScoreboardVisible(false);
      this.el.heroAura.classList.remove('active');
      if (this.el.zombieVision) this.el.zombieVision.classList.remove('active', 'rage');
    }
  }

  resetMatchUI() {
    clearTimeout(this.hitmarkerTimer);
    clearTimeout(this.bannerTimer);
    this.damageFlash = 0;
    this.flashBlind = 0;
    this.damageArcs = [];
    this.el.damageOverlay.style.opacity = '0';
    if (this.el.flashOverlay) this.el.flashOverlay.style.opacity = '0';
    if (this.el.damageDirWrap) this.el.damageDirWrap.innerHTML = '';
    if (this.el.spawnShieldBadge) this.el.spawnShieldBadge.classList.add('hidden');
    if (this.el.quickBagBar) this.el.quickBagBar.classList.add('hidden');
    if (this.el.pickupPrompt) this.el.pickupPrompt.classList.add('hidden');
    if (this.el.c4StatusBar) this.el.c4StatusBar.classList.add('hidden');
    if (this.el.c4ActionWrap) this.el.c4ActionWrap.classList.add('hidden');
    this.el.killfeed.innerHTML = '';
    this.el.killmarkContainer.innerHTML = '';
    this.el.damageNumbers.innerHTML = '';
    this.el.centerBanner.classList.add('hidden');
    this.el.hitmarker.classList.add('hidden');
    this.el.reloadWrap.classList.add('hidden');
    this.setHeroPrompt(false, false);
    this.setScope(false);
    this.setRespawn(false);
    this.setScoreboardVisible(false);
    this.el.heroAura.classList.remove('active');
    if (this.el.zombieVision) this.el.zombieVision.classList.remove('active', 'rage');
    if (this.el.bhopBadge) this.el.bhopBadge.classList.add('hidden');
  }

  setupMatchHeader(mode, mapName, goalText) {
    this.el.radarMapName.textContent = mapName;
    this.el.goal.textContent = goalText;
    if (mode === 'zombie') {
      this.el.modeBadge.textContent = 'ZOMBIE SINH TỬ';
      this.el.blueLabel.textContent = 'CHIẾN BINH';
      this.el.redLabel.textContent = 'ZOMBIE';
    } else if (mode === 'c4') {
      this.el.modeBadge.textContent = 'ĐẶT BOM C4 5v5';
      this.el.blueLabel.textContent = 'VANGUARD';
      this.el.redLabel.textContent = 'PHANTOM';
    } else if (mode === 'gungame') {
      this.el.modeBadge.textContent = 'ĐUA SÚNG GUNGAME';
      this.el.blueLabel.textContent = 'CẤP CỦA BẠN';
      this.el.redLabel.textContent = 'MỤC TIÊU';
    } else if (mode === 'ffa') {
      this.el.modeBadge.textContent = 'ĐẤU ĐƠN FFA';
      this.el.blueLabel.textContent = 'BẠN';
      this.el.redLabel.textContent = 'HẠNG 1';
    } else {
      this.el.modeBadge.textContent = 'ĐẤU ĐỘI 5v5';
      this.el.blueLabel.textContent = 'VANGUARD';
      this.el.redLabel.textContent = 'PHANTOM';
    }
  }

  applyCrosshairSettings(settings) {
    if (!this.el.crosshair || !settings) return;
    const ch = this.el.crosshair;
    ch.style.setProperty('--ch-color', settings.crosshairColor || '#22ff88');
    ch.classList.remove('ch-style-classic', 'ch-style-dot', 'ch-style-tshape', 'ch-size-small', 'ch-size-medium', 'ch-size-large');
    ch.classList.add(`ch-style-${settings.crosshairStyle || 'classic'}`);
    ch.classList.add(`ch-size-${settings.crosshairSize || 'medium'}`);
    this.showDamageNumbers = settings.showDamageNumbers !== false;
    if (this.el.fpsCounter) {
      this.el.fpsCounter.classList.toggle('hidden', !settings.showFps);
    }
  }

  updateUltimate(charge, label, ready = false, activeTimer = 0) {
    if (!this.el.ultWrap) return;
    const pct = Math.max(0, Math.min(100, Math.round(charge)));
    this.el.ultWrap.classList.toggle('ready', ready && activeTimer <= 0);
    this.el.ultWrap.classList.toggle('active', activeTimer > 0);
    if (this.el.ultName) {
      this.el.ultName.textContent =
        activeTimer > 0 ? `🔥 ${label} (${activeTimer.toFixed(1)}s)` : ready ? `⚡ [U] ${label} SẴN SÀNG!` : `⚡ ${label} [U]`;
    }
    if (this.el.ultPct) this.el.ultPct.textContent = `${pct}%`;
    if (this.el.ultFill) this.el.ultFill.style.width = `${pct}%`;
  }

  updateFps(fps, show = true) {
    if (!this.el.fpsCounter) return;
    this.el.fpsCounter.classList.toggle('hidden', !show);
    if (show) {
      this.el.fpsCounter.textContent = `FPS: ${Math.round(fps)}`;
    }
  }

  setSpawnShield(seconds) {
    if (!this.el.spawnShieldBadge) return;
    const active = seconds > 0.05;
    this.el.spawnShieldBadge.classList.toggle('hidden', !active);
    if (active) {
      this.el.spawnShieldBadge.textContent = `🛡️ BẢO VỆ HỒI SINH: ${seconds.toFixed(1)}s`;
    }
  }

  setQuickBagVisible(visible, activeWeaponId = 'ak47') {
    if (!this.el.quickBagBar) return;
    this.el.quickBagBar.classList.toggle('hidden', !visible);
    if (visible) {
      this.el.quickBagBar.querySelectorAll('[data-qbag]').forEach((btn) => {
        btn.classList.toggle('active', btn.getAttribute('data-qbag') === activeWeaponId);
      });
    }
  }

  setPickupPrompt(visible, text = '') {
    if (!this.el.pickupPrompt) return;
    this.el.pickupPrompt.classList.toggle('hidden', !visible);
    if (visible) {
      this.el.pickupPrompt.innerHTML = text;
    }
  }

  updateC4Hud(c4, playerTeam, actionLabel = '', actionProgress = 0) {
    if (this.el.c4StatusBar) {
      if (!c4 || !c4.active) {
        this.el.c4StatusBar.classList.add('hidden');
      } else {
        this.el.c4StatusBar.classList.remove('hidden');
        const isAttacker = playerTeam === c4.attackerTeam;
        this.el.c4StatusBar.classList.toggle('planted', !!c4.planted);
        if (c4.planted) {
          this.el.c4StatusBar.innerHTML = `💣 <strong>BOM C4 ĐÃ ĐẶT TẠI SITE ${c4.site}</strong> — NỔ SAU <b>${Math.max(0, c4.timer).toFixed(1)}s</b>${!isAttacker ? ' • ĐẾN GỠ [E]!' : ' • BẢO VỆ BOM!'}`;
        } else {
          this.el.c4StatusBar.innerHTML = isAttacker
            ? `⚡ <strong>ROUND ${c4.round}</strong> (PHE ĐẶT BOM) — TỚI SITE A HOẶC B GIỮ <b>[E]</b> ĐẶT C4`
            : `🛡️ <strong>ROUND ${c4.round}</strong> (PHE PHÒNG THỦ) — BẢO VỆ SITE A &amp; B!`;
        }
      }
    }
    if (this.el.c4ActionWrap) {
      const showAct = actionProgress > 0.001 && !!actionLabel;
      this.el.c4ActionWrap.classList.toggle('hidden', !showAct);
      if (showAct) {
        if (this.el.c4ActionLabel) this.el.c4ActionLabel.textContent = actionLabel;
        if (this.el.c4ActionFill) this.el.c4ActionFill.style.width = `${Math.min(100, actionProgress * 100)}%`;
      }
    }
  }

  updateScores(blue, red, timeSeconds) {
    this.el.blueScore.textContent = blue;
    this.el.redScore.textContent = red;
    const s = Math.max(0, Math.ceil(timeSeconds));
    const min = Math.floor(s / 60);
    const sec = s % 60;
    this.el.timer.textContent = `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }

  updateVitals(hp, maxHp, armor, stanceText, isHero = false, bhopChain = 0, speedPct = 100, isZombie = false, isRage = false) {
    this.el.hpVal.textContent = Math.max(0, Math.ceil(hp));
    this.el.hpBar.style.width = `${Math.max(0, Math.min(100, (hp / maxHp) * 100))}%`;
    this.el.armorVal.textContent = Math.max(0, Math.ceil(armor));
    this.el.armorBar.style.width = `${Math.max(0, Math.min(100, armor))}%`;
    this.el.stance.textContent = stanceText;
    this.el.heroAura.classList.toggle('active', isHero);
    if (this.el.zombieVision) {
      this.el.zombieVision.classList.toggle('active', isZombie);
      this.el.zombieVision.classList.toggle('rage', isZombie && isRage);
    }
    if (this.el.bhopBadge) {
      const showBhop = bhopChain >= 1;
      this.el.bhopBadge.classList.toggle('hidden', !showBhop);
      if (showBhop) {
        const isMax = bhopChain >= 4;
        this.el.bhopBadge.classList.toggle('max', isMax);
        this.el.bhopBadge.textContent = isMax
          ? `NHẢY ẾCH MAX! • ${speedPct}% TỐC ĐỘ`
          : `NHẢY ẾCH x${bhopChain} • ${speedPct}% TỐC ĐỘ`;
      }
    }
  }

  updateWeapon(weaponDef, mag, reserve, activeSlot, slotLabels) {
    this.el.weaponTitle.textContent = weaponDef.name;
    if (weaponDef.isZombieWeapon) {
      this.el.ammoMag.textContent = '∞';
      this.el.ammoRes.textContent = 'LMB CÀO | RMB VỒ';
    } else if (weaponDef.type === 'melee') {
      this.el.ammoMag.textContent = '∞';
      this.el.ammoRes.textContent = 'CẬN CHIẾN';
    } else if (weaponDef.type === 'grenade') {
      this.el.ammoMag.textContent = mag;
      this.el.ammoRes.textContent = 'LỰU ĐẠN';
    } else {
      this.el.ammoMag.textContent = mag;
      this.el.ammoRes.textContent = reserve;
    }

    if (slotLabels) {
      slotLabels.forEach((lbl, i) => {
        if (this.el.slotNames[i]) this.el.slotNames[i].textContent = lbl;
      });
    }
    this.el.slots.forEach((slotEl, i) => {
      slotEl.classList.toggle('active', i === activeSlot);
    });
  }

  updateReload(isReloading, progress) {
    this.el.reloadWrap.classList.toggle('hidden', !isReloading);
    if (isReloading) {
      this.el.reloadFill.style.width = `${Math.min(100, progress * 100)}%`;
    }
  }

  updateCrosshair(spreadPx, visible = true, isAds = false) {
    this.el.crosshair.classList.toggle('hidden', !visible);
    this.el.crosshair.classList.toggle('ads-mode', !!isAds);
    if (visible) {
      const gap = Math.round(Math.max(isAds ? 3 : 4, Math.min(34, isAds ? spreadPx * 0.45 : spreadPx)));
      this.el.crosshair.style.setProperty('--gap', `${gap}px`);
    }
  }

  setScope(active, zoomText = '2.5x') {
    this.el.scopeOverlay.classList.toggle('hidden', !active);
    if (active) {
      this.el.scopeZoomLabel.textContent = zoomText;
    }
  }

  triggerHitmarker(isHeadshot = false, isKill = false) {
    const hm = this.el.hitmarker;
    hm.classList.remove('hidden', 'headshot', 'kill');
    if (isHeadshot) hm.classList.add('headshot');
    if (isKill) hm.classList.add('kill');
    clearTimeout(this.hitmarkerTimer);
    this.hitmarkerTimer = setTimeout(() => {
      hm.classList.add('hidden');
    }, isKill ? 190 : 120);
  }

  spawnDamageNumber(amount, isHeadshot = false) {
    if (!this.showDamageNumbers) return;
    const el = document.createElement('div');
    el.className = `dmg-num${isHeadshot ? ' hs' : ''}`;
    el.textContent = `-${Math.round(amount)}`;
    const ox = (Math.random() - 0.5) * 44;
    const oy = (Math.random() - 0.5) * 20;
    el.style.transform = `translate(${ox}px, ${oy}px)`;
    this.el.damageNumbers.appendChild(el);
    setTimeout(() => el.remove(), 650);
  }

  triggerDamageFlash(intensity = 0.75) {
    this.damageFlash = Math.min(1, Math.max(this.damageFlash, intensity));
  }

  triggerFlashbang(intensity = 1.0) {
    this.flashBlind = Math.min(1.35, Math.max(this.flashBlind, intensity * 1.25));
  }

  // Spawn a crisp directional red indicator arc pointing directly toward the attacker's world position!
  showDamageDirection(attackerPos) {
    if (!this.el.damageDirWrap || !attackerPos) return;
    const el = document.createElement('div');
    el.className = 'dmg-dir-arc';
    this.el.damageDirWrap.appendChild(el);
    this.damageArcs.push({
      el,
      pos: attackerPos.clone(),
      life: 1.15,
      maxLife: 1.15,
    });
    while (this.damageArcs.length > 5) {
      const old = this.damageArcs.shift();
      old.el.remove();
    }
  }

  tickOverlayFX(dt, playerPos = null, playerYaw = 0) {
    if (this.damageFlash > 0) {
      this.damageFlash = Math.max(0, this.damageFlash - dt * 2.4);
      this.el.damageOverlay.style.opacity = this.damageFlash.toFixed(3);
    }
    if (this.flashBlind > 0 && this.el.flashOverlay) {
      this.flashBlind = Math.max(0, this.flashBlind - dt * 0.48);
      this.el.flashOverlay.style.opacity = Math.min(1, this.flashBlind).toFixed(3);
    }
    if (this.damageArcs.length > 0 && playerPos) {
      // Camera forward is (-sin(yaw), -cos(yaw)), right is (cos(yaw), -sin(yaw))
      const fwdX = -Math.sin(playerYaw);
      const fwdZ = -Math.cos(playerYaw);
      const rightX = Math.cos(playerYaw);
      const rightZ = -Math.sin(playerYaw);
      for (let i = this.damageArcs.length - 1; i >= 0; i--) {
        const arc = this.damageArcs[i];
        arc.life -= dt;
        if (arc.life <= 0) {
          arc.el.remove();
          this.damageArcs.splice(i, 1);
          continue;
        }
        const dx = arc.pos.x - playerPos.x;
        const dz = arc.pos.z - playerPos.z;
        const localFwd = dx * fwdX + dz * fwdZ;
        const localRight = dx * rightX + dz * rightZ;
        const deg = (Math.atan2(localRight, localFwd) * 180) / Math.PI;
        arc.el.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg)`;
        arc.el.style.opacity = Math.min(1, (arc.life / arc.maxLife) * 1.25).toFixed(3);
      }
    }
  }

  // Iconic Free Fire / Truy Kich Killmark Badge at bottom center!
  showKillmark(streak, { isFirstBlood = false, isHeadshot = false, isKnife = false, isGrenade = false, isHero = false, isInfect = false, isHeroKill = false, isWallbang = false, isBarrel = false, isUlt = false } = {}) {
    const c = this.el.killmarkContainer;
    c.innerHTML = '';

    let title = 'KILL';
    let sub = isWallbang ? 'XUYÊN TƯỜNG • WALLBANG!' : 'HẠ GỤC';
    let theme = 'km-normal';
    let icon = '✦';

    if (isUlt) {
      title = 'TITAN ULTIMATE!';
      sub = 'KỸ NĂNG HỦY DIỆT!';
      theme = 'km-gold';
      icon = '⚡';
    } else if (isBarrel) {
      title = 'BARREL BOOM!';
      sub = 'NỔ THÙNG XĂNG CHÍ MẠNG!';
      theme = 'km-orange';
      icon = '🛢️';
    } else if (isHeroKill) {
      title = 'HERO SLAIN!';
      sub = 'TIÊU DIỆT ANH HÙNG!';
      theme = 'km-red';
      icon = '☠';
    } else if (isInfect) {
      title = streak >= 2 ? `INFECTED x${streak}` : 'LÂY NHIỄM!';
      sub = 'BIẾN CHIẾN BINH THÀNH ZOMBIE';
      theme = 'km-red';
      icon = '☣';
    } else if (isHero) {
      title = 'HERO SLASH';
      sub = 'TIÊU DIỆT VĨNH VIỄN!';
      theme = 'km-gold';
      icon = '⚔';
    } else if (streak >= 6) {
      title = 'UNBELIEVABLE!';
      sub = `${streak} MẠNG LIÊN TIẾP${isHeadshot ? ' • HEADSHOT!' : ''}${isWallbang ? ' • XUYÊN TƯỜNG!' : ''}`;
      theme = 'km-gold';
      icon = '★';
    } else if (streak === 5) {
      title = 'RAMPAGE!';
      sub = `5 MẠNG LIÊN TIẾP${isHeadshot ? ' • HEADSHOT!' : ''}${isWallbang ? ' • XUYÊN TƯỜNG!' : ''}`;
      theme = 'km-gold';
      icon = '★';
    } else if (streak === 4) {
      title = 'QUADRA KILL!';
      sub = `4 MẠNG LIÊN TIẾP${isHeadshot ? ' • HEADSHOT!' : ''}${isWallbang ? ' • XUYÊN TƯỜNG!' : ''}`;
      theme = 'km-purple';
      icon = '★';
    } else if (streak === 3) {
      title = 'TRIPLE KILL!';
      sub = `3 MẠNG LIÊN TIẾP${isHeadshot ? ' • HEADSHOT!' : ''}${isWallbang ? ' • XUYÊN TƯỜNG!' : ''}`;
      theme = 'km-orange';
      icon = '✦';
    } else if (streak === 2) {
      title = 'DOUBLE KILL!';
      sub = `2 MẠNG LIÊN TIẾP${isHeadshot ? ' • HEADSHOT!' : ''}${isWallbang ? ' • XUYÊN TƯỜNG!' : ''}`;
      theme = 'km-cyan';
      icon = '✦';
    } else if (isFirstBlood) {
      title = 'FIRST BLOOD!';
      sub = isHeadshot ? 'CHIẾN CÔNG ĐẦU • HEADSHOT!' : isWallbang ? 'CHIẾN CÔNG ĐẦU • XUYÊN TƯỜNG!' : 'CHIẾN CÔNG ĐẦU TIÊN!';
      theme = 'km-red';
      icon = '☠';
    } else if (isKnife) {
      title = 'KNIFE KILL';
      sub = 'HẠ GỤC CẬN CHIẾN';
      theme = 'km-cyan';
      icon = '⚔';
    } else if (isGrenade) {
      title = 'GRENADE KILL';
      sub = 'VỤ NỔ HỦY DIỆT';
      theme = 'km-orange';
      icon = '✹';
    } else if (isWallbang) {
      title = isHeadshot ? 'WALLBANG HEADSHOT!' : 'WALLBANG!';
      sub = 'HẠ GỤC XUYÊN THÙNG GỖ';
      theme = 'km-gold';
      icon = '🧱';
    } else if (isHeadshot) {
      title = 'HEADSHOT!';
      sub = 'XUYÊN ĐẦU CHÍ MẠNG';
      theme = 'km-red';
      icon = '☠';
    }

    const badge = document.createElement('div');
    badge.className = `killmark-badge ${theme}`;
    badge.innerHTML = `
      <div class="km-emblem">${icon}</div>
      <div class="km-title">${title}</div>
      <div class="km-sub">${sub}</div>
    `;
    c.appendChild(badge);
    setTimeout(() => {
      if (badge.parentElement === c) badge.remove();
    }, 1850);
  }

  addKillfeed(killerName, killerTeam, weaponShort, victimName, victimTeam, isHeadshot = false, isWallbang = false) {
    const row = document.createElement('div');
    row.className = 'kf-row';
    const kCls = killerTeam === 'blue' ? 'kf-blue' : killerTeam === 'zombie' ? 'kf-green' : 'kf-red';
    const vCls = victimTeam === 'blue' ? 'kf-blue' : victimTeam === 'zombie' ? 'kf-green' : 'kf-red';
    row.innerHTML = `
      <span class="${kCls}">${killerName}</span>
      <span class="kf-wpn">[${weaponShort}]${isWallbang ? ' <b class="kf-wb" title="Xuyên tường">🧱</b>' : ''}${isHeadshot ? ' <b class="kf-hs">☠</b>' : ''}</span>
      <span class="${vCls}">${victimName}</span>
    `;
    this.el.killfeed.prepend(row);
    while (this.el.killfeed.children.length > 6) {
      this.el.killfeed.lastChild.remove();
    }
    setTimeout(() => {
      row.classList.add('fade');
      setTimeout(() => row.remove(), 400);
    }, 5200);
  }

  showBanner(text, colorClass = '', durationMs = 2600) {
    const b = this.el.centerBanner;
    b.textContent = text;
    b.className = colorClass;
    b.classList.remove('hidden');
    clearTimeout(this.bannerTimer);
    if (durationMs > 0) {
      this.bannerTimer = setTimeout(() => b.classList.add('hidden'), durationMs);
    }
  }

  setHeroPrompt(visible, isZombieRage = false, customHtml = null) {
    this.el.heroPrompt.classList.toggle('hidden', !visible);
    this.el.heroPrompt.classList.toggle('zombie-rage', isZombieRage);
    if (customHtml) {
      this.el.heroPrompt.innerHTML = customHtml;
    } else if (!isZombieRage) {
      this.el.heroPrompt.innerHTML = '<span class="keycap">E</span> HÓA THÂN <strong>ANH HÙNG (HERO)</strong> — SONG KIẾM HUYỀN THOẠI!';
    }
  }

  setRespawn(visible, killerText = '', promptText = 'Nhấn xác nhận hoặc phím Space để hồi sinh') {
    this.el.respawnOverlay.classList.toggle('hidden', !visible);
    if (visible) {
      this.el.respawnKiller.textContent = killerText;
      this.el.respawnCount.textContent = promptText;
    }
  }

  setScoreboardVisible(visible) {
    this.el.scoreboardOverlay.classList.toggle('hidden', !visible);
  }

  renderScoreboard(mode, mapName, rows) {
    const modeTitle = mode === 'zombie' ? 'ZOMBIE SINH TỬ' : mode === 'c4' ? 'ĐẶT BOM C4 5v5' : mode === 'ffa' ? 'ĐẤU ĐƠN FFA' : 'ĐẤU ĐỘI 5v5';
    this.el.sbSub.textContent = `${mapName} — ${modeTitle}`;
    if (mode === 'ffa') {
      const sorted = [...rows].sort((a, b) => b.kills - a.kills);
      this.el.sbColumns.innerHTML = `
        <div class="sb-table-wrap full">
          <div class="sb-team-hdr hdr-gold">BẢNG XẾP HẠNG TỰ DO</div>
          <table>
            <thead><tr><th>Chiến binh</th><th>Hạ gục</th><th>Tử vong</th></tr></thead>
            <tbody>
              ${sorted.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.name}</td><td>${r.kills}</td><td>${r.deaths}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    } else {
      const blue = rows.filter((r) => r.team === 'blue').sort((a, b) => b.kills - a.kills);
      const red = rows.filter((r) => r.team !== 'blue').sort((a, b) => b.kills - a.kills);
      const redTitle = mode === 'zombie' ? 'PHE ZOMBIE' : 'PHANTOM (ĐỎ)';
      const blueTitle = mode === 'zombie' ? 'PHE CHIẾN BINH' : 'VANGUARD (XANH)';
      this.el.sbColumns.innerHTML = `
        <div class="sb-table-wrap">
          <div class="sb-team-hdr hdr-blue">${blueTitle}</div>
          <table>
            <thead><tr><th>Chiến binh</th><th>Hạ gục</th><th>Tử vong</th></tr></thead>
            <tbody>
              ${blue.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.name}</td><td>${r.kills}</td><td>${r.deaths}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>
        <div class="sb-table-wrap">
          <div class="sb-team-hdr ${mode === 'zombie' ? 'hdr-green' : 'hdr-red'}">${redTitle}</div>
          <table>
            <thead><tr><th>Chiến binh</th><th>Hạ gục</th><th>Tử vong</th></tr></thead>
            <tbody>
              ${red.map((r) => `<tr class="${r.isPlayer ? 'me' : ''}"><td>${r.name}</td><td>${r.kills}</td><td>${r.deaths}</td></tr>`).join('')}
            </tbody>
          </table>
        </div>`;
    }
  }

  drawRadar(mapWorld, playerPos, playerYaw, bots, supplyDrops, mode, playerIsZombie = false, c4 = null, playerTeam = 'blue', allyPing = null, empReveal = false) {
    const ctx = this.radarCtx;
    const size = this.el.radarCanvas.width;
    ctx.clearRect(0, 0, size, size);

    // Background
    ctx.fillStyle = 'rgba(10, 17, 27, 0.88)';
    ctx.fillRect(0, 0, size, size);

    const hw = mapWorld.config.halfW;
    const hd = mapWorld.config.halfD;
    const scale = (size - 16) / (Math.max(hw, hd) * 2);
    const toX = (wx) => size / 2 + wx * scale;
    const toY = (wz) => size / 2 + wz * scale;

    // Subtle radar grid
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.1)';
    ctx.lineWidth = 1;
    for (let g = 28; g < size; g += 28) {
      ctx.beginPath();
      ctx.moveTo(g, 0); ctx.lineTo(g, size);
      ctx.moveTo(0, g); ctx.lineTo(size, g);
      ctx.stroke();
    }

    // Map obstacles
    for (const r of mapWorld.radarRects) {
      ctx.fillStyle = r.color;
      ctx.globalAlpha = 0.65;
      ctx.fillRect(toX(r.x), toY(r.z), r.w * scale, r.d * scale);
    }
    ctx.globalAlpha = 1;

    // Bomb Sites A & B + Planted C4 beacon in C4 mode!
    if (mode === 'c4' && mapWorld.bombSites) {
      for (const key of ['A', 'B']) {
        const s = mapWorld.bombSites[key];
        if (!s) continue;
        const sx = toX(s.pos.x);
        const sy = toY(s.pos.z);
        ctx.strokeStyle = key === 'A' ? 'rgba(239,68,68,0.85)' : 'rgba(245,158,11,0.85)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(7, s.radius * scale), 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = key === 'A' ? '#ff6b6b' : '#fbbf24';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(key, sx, sy);
      }
      if (c4 && c4.planted && c4.pos) {
        const bx = toX(c4.pos.x);
        const by = toY(c4.pos.z);
        const pulse = 5 + Math.sin(performance.now() * 0.015) * 2.5;
        ctx.fillStyle = 'rgba(239, 68, 68, 0.95)';
        ctx.beginPath();
        ctx.arc(bx, by, pulse, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Supply drops (Gold pulsing diamonds)
    for (const drop of supplyDrops) {
      if (!drop.active) continue;
      ctx.fillStyle = '#ffd54f';
      ctx.beginPath();
      ctx.arc(toX(drop.pos.x), toY(drop.pos.z), 4, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bots (When player is Zombie, highlight surviving Humans & Golden Heroes so player can hunt them!)
    for (const b of bots) {
      if (!b.alive) continue;
      if (playerIsZombie) {
        const isAllyZombie = b.isZombie;
        ctx.fillStyle = b.isHero ? '#facc15' : !isAllyZombie ? '#38bdf8' : '#22c55e';
        ctx.beginPath();
        ctx.arc(toX(b.pos.x), toY(b.pos.z), b.isHero ? 5.0 : !isAllyZombie ? 4.0 : 3.0, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }

      const isAlly = mode !== 'ffa' && mode !== 'gungame' && b.team === playerTeam;
      const dist = playerPos.distanceTo(b.pos);
      if (!empReveal && !isAlly && !b.isZombie && b.spottedTimer <= 0 && dist > 18) continue;

      ctx.fillStyle = b.isHero ? '#facc15' : isAlly ? '#38bdf8' : b.isBossZombie ? '#ff2a55' : b.isZombie ? '#22ff66' : '#ef4444';
      ctx.beginPath();
      ctx.arc(toX(b.pos.x), toY(b.pos.z), b.isBossZombie || b.isHero ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tactical Ping marker (key Z) on Radar!
    if (allyPing) {
      const gx = toX(allyPing.x);
      const gy = toY(allyPing.z);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(gx, gy, 6 + Math.sin(performance.now() * 0.014) * 2, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Player FOV cone & dot
    const px = toX(playerPos.x);
    const py = toY(playerPos.z);
    // In Three.js camera forward is (-sin(yaw), -cos(yaw))
    const angle = Math.atan2(-Math.cos(playerYaw), -Math.sin(playerYaw));
    ctx.fillStyle = 'rgba(56, 232, 255, 0.22)';
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, 20, angle - 0.55, angle + 0.55);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(px, py, 3.8, 0, Math.PI * 2);
    ctx.fill();
  }
}
