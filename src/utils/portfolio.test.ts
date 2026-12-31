import test from 'node:test';
import assert from 'node:assert/strict';
import { getRouteMeta, normalizePathname } from './seo';
import {
  getAdjacentPrinciple,
  getChapterByPrinciple,
  getPrincipleBySlug,
  getPrincipleSlug,
  getPrinciplesForChapter,
  getReadingProgressRatio,
} from './philosophyState';
import { PHILOSOPHY_CHAPTERS, PHILOSOPHY_PRINCIPLES, PHILOSOPHY_PREFACE, PHILOSOPHY_CLOSING } from '../data/philosophy';
import { computeAnchorOpacity, computeAutoHideVisibility } from './navigation';
import {
  HANDOFF_TIMING,
  PRINCIPLE_SPATIAL_WAYPOINTS,
  PRINCIPLE_WORLD_STATIONS,
  PRINCIPLE_ENTRY_VECTORS,
  WORLD_CAMERA_FOV_DEG,
  buildPrincipleTimelineSegments,
  computePrincipleCameraCue,
  computePrincipleSculptureCue,
  computePrincipleTextPlaneCue,
  computeWorldCameraPose,
  computeWorldTextPlaneCue,
  getLayoutProfile,
  getWorldEntranceTiming,
  getWorldReadingFraming,
  getWorldStationPosition,
} from './principlesTimeline';
import { ACHIEVEMENT_ITEMS, getAchievementMetaLine } from '../data/achievements';
import {
  buildOpticalWaveClipPath,
  computeGalleryPanelPose,
  computeShortestCircularDelta,
  getGalleryWaveConfig,
  wrapCircularOffset,
} from './certificateGallery';
import {
  CENTER_GLITCH_SLITS,
  EDITORIAL_BAR_SLABS,
  clampProgress01,
  computeCenterSlitBridgeOpacity,
  computeFullRowGlitch,
  computeIndicatorPhase,
  computeProgressClipPath,
  computeRightClipInsetPercent,
} from './barcodeProgress';

test('normalizePathname cleans trailing slashes and root', () => {
  assert.equal(normalizePathname(''), '/');
  assert.equal(normalizePathname('/'), '/');
  assert.equal(normalizePathname('/philosophy/'), '/philosophy');
  assert.equal(normalizePathname('leadership///'), '/leadership');
});

test('getRouteMeta returns unique SEO titles and canonical URLs including Part 2 Philosophy title', () => {
  const origin = 'https://example.com';
  const paths = ['/', '/leadership', '/engineering', '/innovation', '/philosophy'];
  const titles = new Set<string>();

  for (const path of paths) {
    const meta = getRouteMeta(path, origin);
    assert.equal(meta.canonicalUrl, `${origin}${path}`);
    assert.ok(meta.title.includes('Jamaludin Darmansah'));
    assert.ok(meta.description.length >= 90);
    titles.add(meta.title);
  }

  assert.equal(titles.size, 5);
  assert.equal(
    getRouteMeta('/philosophy', origin).title,
    'The Mind Behind the Work | Jamaludin Darmansah'
  );
  assert.equal(getRouteMeta('/philosophy', origin).jsonLd['@type'], 'CollectionPage');
});

test('philosophy structure matches Part 2 chapter counts (3, 2, 2, 2, 1)', () => {
  assert.equal(PHILOSOPHY_CHAPTERS.length, 5);
  assert.equal(PHILOSOPHY_PRINCIPLES.length, 10);

  const counts = PHILOSOPHY_CHAPTERS.map((chapter) => getPrinciplesForChapter(chapter.id).length);
  assert.deepEqual(counts, [3, 2, 2, 2, 1]);
  assert.equal(PHILOSOPHY_PRINCIPLES[0].titleId, 'Semesta');
  assert.equal(PHILOSOPHY_PRINCIPLES[0].subtitleEn, 'The Universe of Possibilities');
});

test('all 10 principles and 5 chapters include complete approved bilingual manuscript copy', () => {
  const expectedTitles = [
    'Semesta',
    'Kehidupan',
    'Kefanaan',
    'Harapan',
    'Keteguhan',
    'Manusia',
    'Tanggung Jawab',
    'Kebijaksanaan',
    'Pemecahan Masalah',
    'Warisan',
  ];

  assert.equal(PHILOSOPHY_PREFACE.eyebrow, 'THE PREFACE');
  assert.equal(PHILOSOPHY_PREFACE.paragraphs.en.length, 3);
  assert.equal(PHILOSOPHY_PREFACE.paragraphs.id.length, 3);
  assert.equal(PHILOSOPHY_CLOSING.heading, 'A Direction Not a Final Destination');
  assert.equal(PHILOSOPHY_CLOSING.paragraphs.en.length, 2);
  assert.equal(PHILOSOPHY_CLOSING.paragraphs.id.length, 2);

  PHILOSOPHY_CHAPTERS.forEach((chapter) => {
    assert.ok(chapter.titleId.length > 0);
    assert.ok(chapter.description.en.length > 20);
    assert.ok(chapter.description.id.length > 20);
  });

  assert.deepEqual(
    PHILOSOPHY_PRINCIPLES.map((p) => p.titleId),
    expectedTitles
  );

  PHILOSOPHY_PRINCIPLES.forEach((principle) => {
    assert.ok(principle.subtitleEn && principle.subtitleEn.length > 5);
    assert.equal(principle.reflection.en?.length, 1);
    assert.equal(principle.reflection.id?.length, 1);
  });
});

test('getChapterByPrinciple resolves exact owning chapter', () => {
  assert.equal(getChapterByPrinciple('p-01').roman, 'I');
  assert.equal(getChapterByPrinciple('p-03').roman, 'I');
  assert.equal(getChapterByPrinciple('p-04').roman, 'II');
  assert.equal(getChapterByPrinciple('p-06').roman, 'III');
  assert.equal(getChapterByPrinciple('p-08').roman, 'IV');
  assert.equal(getChapterByPrinciple('p-10').roman, 'V');
});

test('getAdjacentPrinciple wraps cleanly forward and backward', () => {
  assert.equal(getAdjacentPrinciple('p-01', -1).id, 'p-10');
  assert.equal(getAdjacentPrinciple('p-10', 1).id, 'p-01');
  assert.equal(getAdjacentPrinciple('p-07', 1).id, 'p-08');
});

test('getReadingProgressRatio clamps cleanly between 0 and 1', () => {
  assert.equal(getReadingProgressRatio(0, 2000, 1000), 0);
  assert.equal(getReadingProgressRatio(500, 2000, 1000), 0.5);
  assert.equal(getReadingProgressRatio(1500, 2000, 1000), 1);
  assert.equal(getReadingProgressRatio(0, 800, 900), 0);
});

test('Principle 02 title matches Refinement Prompt (Kehidupan)', () => {
  assert.equal(PHILOSOPHY_PRINCIPLES[1].titleId, 'Kehidupan');
});

test('computeAutoHideVisibility ignores tiny jitter and respects top zone and open menu', () => {
  // Always visible near top
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 20, lastScrollY: 80, currentlyVisible: false, isMenuOpen: false }),
    { visible: true, nextLastScrollY: 20 }
  );

  // Small jitter below threshold keeps current state without updating anchor
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 208, lastScrollY: 200, currentlyVisible: true, isMenuOpen: false }),
    { visible: true, nextLastScrollY: 200 }
  );

  // Scrolling down past threshold hides smoothly
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 240, lastScrollY: 200, currentlyVisible: true, isMenuOpen: false }),
    { visible: false, nextLastScrollY: 240 }
  );

  // Scrolling up past threshold reveals smoothly
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 200, lastScrollY: 240, currentlyVisible: false, isMenuOpen: false }),
    { visible: true, nextLastScrollY: 200 }
  );

  // Never auto-hide while menu overlay is open
  assert.deepEqual(
    computeAutoHideVisibility({ scrollY: 600, lastScrollY: 200, currentlyVisible: true, isMenuOpen: true }),
    { visible: true, nextLastScrollY: 600 }
  );
});

test('computeAnchorOpacity peaks at center and smoothly zeroes outside fade radius', () => {
  assert.equal(computeAnchorOpacity(450, 900), 1);
  assert.equal(computeAnchorOpacity(1600, 900), 0);
  const mid = computeAnchorOpacity(150, 900);
  assert.ok(mid > 0 && mid < 1);
});

test('all ten principle anchor IDs match stable principle-* identifiers and resolve hashes', () => {
  const expectedIds = [
    'principle-semesta',
    'principle-kehidupan',
    'principle-kefanaan',
    'principle-harapan',
    'principle-keteguhan',
    'principle-manusia',
    'principle-tanggung-jawab',
    'principle-kebijaksanaan',
    'principle-pemecahan-masalah',
    'principle-warisan',
  ];

  const actualIds = PHILOSOPHY_PRINCIPLES.map((p) => getPrincipleSlug(p));
  assert.deepEqual(actualIds, expectedIds);
  assert.equal(new Set(actualIds).size, 10);

  PHILOSOPHY_PRINCIPLES.forEach((principle, idx) => {
    const canonical = expectedIds[idx];
    const legacy = canonical.replace(/^principle-/, '');
    assert.equal(getPrincipleBySlug(`#${canonical}`)?.id, principle.id);
    assert.equal(getPrincipleBySlug(legacy)?.id, principle.id);
  });
});

test('Sequential Cinematic Depth Handoff never shows two principles simultaneously across entire timeline', () => {
  const profiles = [
    getLayoutProfile(390, 844),
    getLayoutProfile(768, 1024),
    getLayoutProfile(844, 390),
    getLayoutProfile(1440, 900),
  ];

  for (const lang of ['en', 'id'] as const) {
    const segs = buildPrincipleTimelineSegments(PHILOSOPHY_PRINCIPLES, lang);
    for (const profile of profiles) {
      // Sample 1000 points across [0, 1] including every boundary
      for (let step = 0; step <= 1000; step += 1) {
        const p = step / 1000;
        let visibleCount = 0;
        for (let i = 0; i < segs.length; i += 1) {
          const localT = (p - segs[i].start) / segs[i].span;
          const cue = computePrincipleSculptureCue(segs[i].principle, i, segs.length, localT, profile);
          if (cue.opacity > 0.0001) {
            visibleCount += 1;
          }
          assert.ok(
            cue.scaleMul >= HANDOFF_TIMING.minDepthScale - 1e-6 && cue.scaleMul <= 1.0 + 1e-6,
            `scaleMul ${cue.scaleMul} out of [${HANDOFF_TIMING.minDepthScale}, 1.0] for principle ${i + 1}`
          );
        }
        assert.ok(
          visibleCount <= 1,
          `Expected <= 1 visible object at progress ${p} (${lang}, ${profile.width}x${profile.height}), got ${visibleCount}`
        );
      }

      // Verify exact Phase B zero-opacity central handoff gap at every boundary i -> i+1
      for (let i = 0; i < segs.length - 1; i += 1) {
        const prevEnd = computePrincipleSculptureCue(segs[i].principle, i, segs.length, 0.99, profile);
        const boundaryPrev = computePrincipleSculptureCue(segs[i].principle, i, segs.length, 1.0, profile);
        const boundaryNext = computePrincipleSculptureCue(segs[i + 1].principle, i + 1, segs.length, 0.0, profile);
        const nextEarly = computePrincipleSculptureCue(segs[i + 1].principle, i + 1, segs.length, 0.02, profile);
        assert.equal(prevEnd.opacity, 0);
        assert.equal(boundaryPrev.opacity, 0);
        assert.equal(boundaryNext.opacity, 0);
        assert.equal(nextEarly.opacity, 0);
      }

      // Verify readable hold sits at exact 1.0 opacity & 1.0 scale, and identical central anchor across all 10
      const baseAnchorX = computePrincipleSculptureCue(segs[0].principle, 0, segs.length, 0.7, profile).centerXFrac;
      const baseAnchorY = computePrincipleSculptureCue(segs[0].principle, 0, segs.length, 0.7, profile).centerYFrac;
      for (let i = 0; i < segs.length; i += 1) {
        const readLocal = (segs[i].readProgress - segs[i].start) / segs[i].span;
        const holdCue = computePrincipleSculptureCue(segs[i].principle, i, segs.length, readLocal, profile);
        assert.equal(holdCue.opacity, 1);
        assert.equal(holdCue.scaleMul, 1);
        assert.equal(holdCue.zOffset, 0);
        assert.equal(holdCue.centerXFrac, baseAnchorX);
        assert.equal(holdCue.centerYFrac, baseAnchorY);

        // Reverse-scroll determinism: identical evaluation regardless of call history
        const revCue = computePrincipleSculptureCue(segs[i].principle, i, segs.length, readLocal, profile);
        assert.deepEqual(revCue, holdCue);
      }
    }
  }
});

test('Spatial Editorial Journey defines 10 distinct trajectories that settle strictly flat during reading and scale down on mobile', () => {
  assert.equal(PRINCIPLE_SPATIAL_WAYPOINTS.length, 10);

  const signatures = new Set(
    PRINCIPLE_SPATIAL_WAYPOINTS.map(
      (wp) =>
        `${wp.sculptArriveX},${wp.sculptArriveY},${wp.sculptDepartX},${wp.sculptDepartY},${wp.textArriveX},${wp.textArriveY}`
    )
  );
  assert.equal(signatures.size, 10, 'Every principle scene must have a unique spatial trajectory');

  const desktop = getLayoutProfile(1440, 900);
  const mobile = getLayoutProfile(390, 844);
  const segs = buildPrincipleTimelineSegments(PHILOSOPHY_PRINCIPLES, 'en');

  for (let i = 0; i < segs.length; i += 1) {
    const readLocal = (segs[i].readProgress - segs[i].start) / segs[i].span;

    const camHold = computePrincipleCameraCue(i, segs.length, readLocal, desktop);
    assert.equal(camHold.offsetX, 0);
    assert.equal(camHold.offsetY, 0);
    assert.equal(camHold.offsetZ, 0);
    assert.equal(camHold.rollZ, 0);

    const textHold = computePrincipleTextPlaneCue(i, segs.length, readLocal, desktop);
    assert.equal(textHold.x, 0);
    assert.equal(textHold.y, 0);
    assert.equal(textHold.z, 0);
    assert.equal(textHold.rotX, 0);
    assert.equal(textHold.rotY, 0);
    assert.equal(textHold.scale, 1);
    assert.equal(textHold.blur, 0);
    assert.equal(textHold.opacity, 1);

    const deskArrive = computePrincipleTextPlaneCue(i, segs.length, 0.02, desktop);
    const mobArrive = computePrincipleTextPlaneCue(i, segs.length, 0.02, mobile);
    assert.ok(Math.abs(mobArrive.x) <= Math.abs(deskArrive.x) + 1e-6);
    assert.ok(Math.abs(mobArrive.y) <= Math.abs(deskArrive.y) + 1e-6);
    assert.ok(Math.abs(mobArrive.rotX) <= Math.abs(deskArrive.rotX) + 1e-6);
    assert.ok(Math.abs(mobArrive.rotY) <= Math.abs(deskArrive.rotY) + 1e-6);
  }
});

test('Directional Zoom-In Arrival isolates 10 off-frame entries, gates Phase D reveal, preserves comet-like exit, and handles 7 responsive viewports', () => {
  assert.equal(PRINCIPLE_WORLD_STATIONS.length, 10);
  assert.equal(PRINCIPLE_ENTRY_VECTORS.length, 10);

  const zValues = PRINCIPLE_WORLD_STATIONS.map((st) => st.z);
  assert.deepEqual(zValues, [0, -20, -40, -60, -80, -100, -120, -140, -160, -180]);

  const entrySignatures = new Set(
    PRINCIPLE_ENTRY_VECTORS.map((v) => `${v.screenNdcX},${v.screenNdcY},${v.entryDepth}`)
  );
  assert.equal(entrySignatures.size, 10, 'All 10 principles must use distinct directional entry trajectories');

  const profiles = [
    getLayoutProfile(360, 640),
    getLayoutProfile(390, 660),
    getLayoutProfile(390, 800),
    getLayoutProfile(430, 932),
    getLayoutProfile(768, 1024),
    getLayoutProfile(844, 390),
    getLayoutProfile(1440, 900),
  ];

  // Project sculpture center into exact screen-space NDC relative to active camera pose
  const projectToScreenNdc = (
    pose: ReturnType<typeof computeWorldCameraPose>,
    sx: number,
    sy: number,
    sz: number,
    profile: ReturnType<typeof getLayoutProfile>
  ) => {
    const fx = pose.lookX - pose.posX;
    const fy = pose.lookY - pose.posY;
    const fz = pose.lookZ - pose.posZ;
    const fLen = Math.hypot(fx, fy, fz) || 1;
    const fux = fx / fLen;
    const fuy = fy / fLen;
    const fuz = fz / fLen;
    // Right = normalize(forward x up(0,1,0)) = (-fuz, 0, fux)
    const rxRaw = -fuz;
    const rzRaw = fux;
    const rLen = Math.hypot(rxRaw, rzRaw) || 1;
    const rux = rxRaw / rLen;
    const ruz = rzRaw / rLen;
    // Up = right x forward
    const uux = -ruz * fuy;
    const uuy = ruz * fux - rux * fuz;
    const uuz = rux * fuy;

    const dx = sx - pose.posX;
    const dy = sy - pose.posY;
    const dz = sz - pose.posZ;
    const camZ = dx * fux + dy * fuy + dz * fuz;
    const camX = dx * rux + dz * ruz;
    const camY = dx * uux + dy * uuy + dz * uuz;

    const halfTan = Math.tan((WORLD_CAMERA_FOV_DEG * 0.5 * Math.PI) / 180);
    const aspect = profile.width / profile.height;
    return {
      ndcX: camX / (camZ * halfTan * aspect),
      ndcY: camY / (camZ * halfTan),
      dist: Math.hypot(dx, dy, dz),
    };
  };

  for (const lang of ['en', 'id'] as const) {
    const segs = buildPrincipleTimelineSegments(PHILOSOPHY_PRINCIPLES, lang);

    // 1) Verify strict Phase D sequential reveal AFTER focal arrival AND strict 5-step Typography-First Departure BEFORE 3D comet exit
    for (let i = 0; i < segs.length; i += 1) {
      const t = getWorldEntranceTiming(i, segs.length);
      assert.ok(t.holdStart <= t.numeralStart, `P${i + 1} numeral must wait for focal arrival`);
      assert.ok(t.numeralStart < t.titleStart, `P${i + 1} numeral must precede title`);
      assert.ok(t.titleStart < t.subtitleStart, `P${i + 1} title must precede subtitle`);
      assert.ok(t.subtitleStart < t.eyebrowStart, `P${i + 1} subtitle must precede eyebrow`);
      assert.ok(t.eyebrowStart < t.wipeStart, `P${i + 1} eyebrow must precede paragraph wipe`);
      assert.ok(t.wipeEnd <= t.readStart, `P${i + 1} wipe must finish by readStart`);
      assert.ok(t.readStart < t.reflectionExitStart, `P${i + 1} must retain a calm reading hold before text exits`);
      // Reverse exit order: 1. Reflection -> 2. Label -> 3. Tagline -> 4. Title -> 5. Numeral -> ALL cleared BEFORE holdEnd!
      assert.ok(t.reflectionExitStart < t.eyebrowExitStart, `P${i + 1} reflection must start exiting before label`);
      assert.ok(t.eyebrowExitStart < t.subtitleExitStart, `P${i + 1} label must start exiting before tagline`);
      assert.ok(t.subtitleExitStart < t.titleExitStart, `P${i + 1} tagline must start exiting before title`);
      assert.ok(t.titleExitStart < t.numeralExitStart, `P${i + 1} title must start exiting before numeral`);
      assert.ok(t.reflectionExitEnd < t.eyebrowExitEnd, `P${i + 1} reflection must finish clearing before label`);
      assert.ok(t.eyebrowExitEnd < t.subtitleExitEnd, `P${i + 1} label must finish clearing before tagline`);
      assert.ok(t.subtitleExitEnd < t.titleExitEnd, `P${i + 1} tagline must finish clearing before title`);
      assert.ok(t.titleExitEnd < t.numeralExitEnd, `P${i + 1} title must finish clearing before numeral`);
      assert.ok(
        t.numeralExitEnd < t.holdEnd,
        `P${i + 1} ALL typography (${t.numeralExitEnd}) must finish clearing BEFORE 3D comet exit (${t.holdEnd})`
      );
      assert.ok(
        segs[i].readProgress >= segs[i].start + segs[i].span * t.readStart &&
          segs[i].readProgress <= segs[i].start + segs[i].span * t.reflectionExitStart,
        `P${i + 1} readProgress must sit cleanly inside calm Reading State [readStart, reflectionExitStart]`
      );
    }

    // 1b) Verify strict HORIZONTAL-ONLY alternating RIGHT <-> LEFT arrival vectors
    for (let i = 0; i < PRINCIPLE_ENTRY_VECTORS.length; i += 1) {
      const vec = PRINCIPLE_ENTRY_VECTORS[i];
      const expectedSign = i % 2 === 0 ? 1 : -1;
      assert.equal(Math.sign(vec.screenNdcX), expectedSign, `P${i + 1} desktop entry must alternate RIGHT/LEFT`);
      assert.equal(Math.sign(vec.portraitNdcX), expectedSign, `P${i + 1} portrait entry must alternate RIGHT/LEFT`);
      assert.equal(vec.screenNdcY, 0, `P${i + 1} screenNdcY must be strictly 0 (horizontal only)`);
      assert.equal(vec.portraitNdcY, 0, `P${i + 1} portraitNdcY must be strictly 0 (horizontal only)`);
      assert.equal(vec.curveBendY, 0, `P${i + 1} curveBendY must be strictly 0 (no vertical arc)`);
      assert.equal(vec.entryRotX, 0, `P${i + 1} entryRotX must be strictly 0 (no vertical pitch tumble)`);
    }

    for (const profile of profiles) {
      // 2) Verify single focal object isolation, dark switch gap, and collision-free preserved comet exit
      let sawDarkGap = false;
      let minExitDist = Infinity;

      for (let step = 0; step <= 1000; step += 1) {
        const p = step / 1000;
        const pose = computeWorldCameraPose(segs, p, profile);
        assert.ok(
          pose.activeIndex === null || (pose.activeIndex >= 0 && pose.activeIndex < 10),
          `Invalid activeIndex ${pose.activeIndex}`
        );
        if (pose.activeIndex === null) sawDarkGap = true;
        if (pose.inEntrance) {
          assert.equal(pose.objOffsetY, 0, `Horizontal arrival must keep objOffsetY === 0`);
        }
        if (pose.inExit && pose.activeIndex !== null) {
          const st = getWorldStationPosition(pose.activeIndex, profile);
          const dist = Math.hypot(pose.posX - st.x, pose.posY - st.y, pose.posZ - st.z);
          if (dist < minExitDist) minExitDist = dist;
          assert.equal(pose.objOffsetX, 0);
          assert.equal(pose.objOffsetY, 0);
          assert.equal(pose.objOffsetZ, 0);
          assert.equal(pose.objRotX, 0);
          assert.equal(pose.objRotY, 0);
          assert.equal(pose.objRotZ, 0);
        }
      }
      assert.ok(sawDarkGap, 'Must include dark visual clearance gap between comet exit and next arrival');
      assert.ok(
        minExitDist > 1.5,
        `Preserved comet exit clipped too close (${minExitDist.toFixed(2)}) on ${profile.width}x${profile.height}`
      );

      // 3) Verify every principle starts OFF-FRAME horizontally, small (perspective scale <= 0.30), hides text during arrival & departure, and clears on exit
      for (let i = 0; i < segs.length; i += 1) {
        const t = getWorldEntranceTiming(i, segs.length);
        const rest = getWorldReadingFraming(i, profile);
        const st = getWorldStationPosition(i, profile);

        const enterLocal = t.enterStart + (i === 0 ? 0 : 0.002);
        const enterP = segs[i].start + segs[i].span * enterLocal;
        const enterPose = computeWorldCameraPose(segs, enterP, profile);
        assert.equal(enterPose.activeIndex, i);
        assert.equal(enterPose.inEntrance, true);
        assert.equal(enterPose.objOffsetY, 0);

        const proj = projectToScreenNdc(
          enterPose,
          st.x + enterPose.objOffsetX,
          st.y + enterPose.objOffsetY,
          st.z + enterPose.objOffsetZ,
          profile
        );
        assert.ok(
          Math.abs(proj.ndcX) >= 1.1,
          `P${i + 1} (${profile.width}x${profile.height}) must start off-frame horizontally (ndcX=${proj.ndcX.toFixed(2)})`
        );
        const scaleRatio = rest.dist / proj.dist;
        assert.ok(
          scaleRatio <= 0.3,
          `P${i + 1} (${profile.width}x${profile.height}) initial perspective scale ${scaleRatio.toFixed(3)} must be <= 0.30`
        );

        // Zero text opacity during Horizontal Spatial Arrival before holdStart
        const midEnterLocal = (t.enterStart + t.holdStart) * 0.5;
        const preText = computeWorldTextPlaneCue(i, segs.length, midEnterLocal, profile);
        assert.equal(preText.opacity, 0, `P${i + 1} (${lang}) typography must stay hidden during arrival`);

        // Zero text opacity AND zero forward-rush Z when 3D comet departure starts at holdEnd
        const atExitStartText = computeWorldTextPlaneCue(i, segs.length, t.holdEnd, profile);
        assert.equal(atExitStartText.opacity, 0, `P${i + 1} (${lang}) typography must be FULLY cleared before 3D comet exit begins`);
        assert.equal(atExitStartText.z, 0, `P${i + 1} typography must not fly forward across 3D sculpture`);
        assert.equal(atExitStartText.x, 0, `P${i + 1} typography must not sweep sideways across 3D sculpture`);

        // Verify 3D object stays stationary while typography is exiting
        const midTextExitLocal = (t.reflectionExitStart + t.numeralExitEnd) * 0.5;
        const midTextExitPose = computeWorldCameraPose(
          segs,
          segs[i].start + segs[i].span * midTextExitLocal,
          profile
        );
        assert.equal(midTextExitPose.inExit, false, `P${i + 1} 3D object must stay stationary until typography fully exits`);
        assert.equal(midTextExitPose.inTransit, false, `P${i + 1} camera must remain locked during typography exit`);

        // Confirm preserved comet exit sweeps station off-frame or behind camera by seg.end (01..09)
        if (i < segs.length - 1) {
          const exitEndP = segs[i].end - 0.0005;
          const exitEndPose = computeWorldCameraPose(segs, exitEndP, profile);
          assert.equal(exitEndPose.inExit, true);
          assert.equal(exitEndPose.activeIndex, i);
          const exitProj = projectToScreenNdc(exitEndPose, st.x, st.y, st.z, profile);
          assert.ok(
            exitEndPose.posZ < rest.posZ - 6.0 &&
              (exitEndPose.posZ < st.z ||
                Math.abs(exitProj.ndcX) >= 1.2 ||
                Math.abs(exitProj.ndcY) >= 1.2),
            `P${i + 1} (${profile.width}x${profile.height}) comet exit should sweep off-frame or behind camera by boundary (camZ=${exitEndPose.posZ.toFixed(2)}, restZ=${rest.posZ.toFixed(2)}, ndc=${exitProj.ndcX.toFixed(2)},${exitProj.ndcY.toFixed(2)})`
          );

          const gapP = segs[i + 1].start + segs[i + 1].span * 0.01;
          const gapPose = computeWorldCameraPose(segs, gapP, profile);
          assert.equal(gapPose.activeIndex, null, `Clearance gap before P${i + 2} must render ZERO objects`);
        }
      }

      // 4) Verify Reading Checkpoint rests bit-exact with zero offset, zero travel rotation, and flat text plane
      for (let i = 0; i < segs.length; i += 1) {
        const readP = segs[i].readProgress;
        const pose = computeWorldCameraPose(segs, readP, profile);
        const expectedFraming = getWorldReadingFraming(i, profile);
        assert.equal(pose.activeIndex, i);
        assert.equal(pose.inEntrance, false);
        assert.equal(pose.inExit, false);
        assert.equal(pose.inTransit, false);
        assert.equal(pose.rollZ, 0);
        assert.equal(pose.objOffsetX, 0);
        assert.equal(pose.objOffsetY, 0);
        assert.equal(pose.objOffsetZ, 0);
        assert.equal(pose.objRotX, 0);
        assert.equal(pose.objRotY, 0);
        assert.equal(pose.objRotZ, 0);
        assert.ok(Math.abs(pose.posX - expectedFraming.posX) < 1e-6);
        assert.ok(Math.abs(pose.posY - expectedFraming.posY) < 1e-6);
        assert.ok(Math.abs(pose.posZ - expectedFraming.posZ) < 1e-6);

        const localT = (readP - segs[i].start) / segs[i].span;
        const plane = computeWorldTextPlaneCue(i, segs.length, localT, profile);
        assert.equal(plane.x, 0);
        assert.equal(plane.y, 0);
        assert.equal(plane.z, 0);
        assert.equal(plane.rotX, 0);
        assert.equal(plane.rotY, 0);
        assert.equal(plane.scale, 1);
        assert.equal(plane.blur, 0);
        assert.equal(plane.opacity, 1);

        // Reverse-scroll determinism
        computeWorldCameraPose(segs, 1 - readP, profile);
        const revPose = computeWorldCameraPose(segs, readP, profile);
        assert.deepEqual(revPose, pose);
      }
    }
  }
});

test('ACHIEVEMENT_ITEMS covers strictly 3 categories (LEADERSHIP 2026, INNOVATION 2025, ENGINEERING) with zero Philosophy slide and honest Engineering editorial plate', () => {
  assert.equal(ACHIEVEMENT_ITEMS.length, 4);

  const routes = ACHIEVEMENT_ITEMS.map((item) => item.route);
  assert.deepEqual(routes, ['/leadership', '/innovation', '/innovation', '/engineering']);

  const categories = [...new Set(ACHIEVEMENT_ITEMS.map((item) => item.category))];
  assert.deepEqual(categories, ['leadership', 'innovation', 'engineering']);

  // Single-line category + year headers with zero separators
  assert.equal(getAchievementMetaLine(ACHIEVEMENT_ITEMS[0], 'en'), 'LEADERSHIP 2026');
  assert.equal(getAchievementMetaLine(ACHIEVEMENT_ITEMS[1], 'en'), 'INNOVATION 2025');
  assert.equal(getAchievementMetaLine(ACHIEVEMENT_ITEMS[2], 'en'), 'INNOVATION 2025');
  assert.equal(getAchievementMetaLine(ACHIEVEMENT_ITEMS[3], 'en'), 'ENGINEERING');
  assert.equal(getAchievementMetaLine(ACHIEVEMENT_ITEMS[0], 'id'), 'KEPEMIMPINAN 2026');
  assert.equal(getAchievementMetaLine(ACHIEVEMENT_ITEMS[1], 'id'), 'INOVASI 2025');
  assert.equal(getAchievementMetaLine(ACHIEVEMENT_ITEMS[3], 'id'), 'ENGINEERING');

  const decorativeChars = /[·•/—–×→]/;
  for (const item of ACHIEVEMENT_ITEMS) {
    assert.notEqual(item.route, '/philosophy');
    assert.ok(item.imageAlt.en.length > 20 && item.imageAlt.id.length > 20);
    assert.ok(item.aspectRatio > 1.35 && item.aspectRatio < 1.5);

    if (item.plateKind === 'certificate') {
      assert.ok(item.imageSrc && item.imageSrc.startsWith('/assets/certificates/'));
    } else {
      assert.equal(item.plateKind, 'editorial-engineering');
      assert.equal(item.imageSrc, undefined, 'Engineering editorial plate must not fabricate a certificate scan');
    }

    // UI display text must avoid decorative separators
    assert.equal(decorativeChars.test(getAchievementMetaLine(item, 'en')), false);
    assert.equal(decorativeChars.test(getAchievementMetaLine(item, 'id')), false);
    assert.equal(decorativeChars.test(item.title.en), false);
    assert.equal(decorativeChars.test(item.title.id), false);
    assert.equal(decorativeChars.test(item.institution.en), false);
    assert.equal(decorativeChars.test(item.institution.id), false);
    assert.equal(decorativeChars.test(item.ctaLabel.en), false);
    assert.equal(decorativeChars.test(item.ctaLabel.id), false);
  }
});

test('computeGalleryPanelPose glides horizontally with optical wave surface distortion settling strictly flat and crisp at rest', () => {
  const viewports: Array<[number, number]> = [
    [360, 640],
    [390, 844],
    [844, 390],
    [768, 1024],
    [1440, 900],
    [1920, 1080],
  ];
  const total = ACHIEVEMENT_ITEMS.length;

  assert.equal(wrapCircularOffset(3, total), -1);
  assert.equal(wrapCircularOffset(-3, total), 1);
  assert.equal(computeShortestCircularDelta(3, 0, total), 1);
  assert.equal(computeShortestCircularDelta(0, 3, total), -1);

  // Exact rectangular clipPath at rest; smooth cubic wave during active motion
  assert.equal(buildOpticalWaveClipPath(0, 0, 0), 'M 0 0 L 1 0 L 1 1 L 0 1 Z');
  const activeClip = buildOpticalWaveClipPath(0.85, 0.85, 1.1);
  assert.ok(activeClip.includes('C '), 'Active wave clipPath must use smooth cubic Bézier edge curvature');

  for (const [width, height] of viewports) {
    const config = getGalleryWaveConfig(width, height);

    for (let activeIdx = 0; activeIdx < total; activeIdx += 1) {
      const focused = computeGalleryPanelPose(activeIdx, activeIdx, config, total);
      assert.equal(focused.xPx, 0);
      assert.equal(focused.yPx, 0);
      assert.equal(focused.zPx, 0);
      assert.equal(focused.scale, 1);
      assert.equal(focused.rotateYDeg, 0);
      assert.equal(focused.rotateZDeg, 0);
      assert.equal(focused.opacity, 1);
      assert.equal(focused.blurPx, 0);
      assert.equal(focused.distortionStrength, 0);
      assert.equal(focused.signedMotion, 0);
      assert.equal(focused.zIndex, 100);

      // Symmetrical flanking horizontal neighbors on 4-panel circular loop
      const nextIdx = (activeIdx + 1) % total;
      const prevIdx = (activeIdx - 1 + total) % total;
      const next = computeGalleryPanelPose(nextIdx, activeIdx, config, total);
      const prev = computeGalleryPanelPose(prevIdx, activeIdx, config, total);

      assert.ok(next.xPx > config.panelWidthPx * 0.72);
      assert.ok(prev.xPx < -config.panelWidthPx * 0.72);
      assert.equal(next.yPx, 0, 'Panels must glide horizontally without vertical wave bounce');
      assert.equal(prev.yPx, 0, 'Panels must glide horizontally without vertical wave bounce');
      assert.equal(next.rotateZDeg, 0, 'Panels must not roll diagonally');
      assert.equal(prev.rotateZDeg, 0, 'Panels must not roll diagonally');
      assert.ok(next.zPx < -30 && prev.zPx < -30, 'Adjacent panels must recede deeper along Z axis');
      assert.ok(Math.abs(next.zPx - prev.zPx) < 1e-6);
      assert.ok(next.rotateYDeg < 0 && prev.rotateYDeg > 0);
      assert.ok(next.scale < 0.85 && next.opacity > 0.3 && next.opacity < 0.5);
      assert.ok(next.blurPx > 1.0 && prev.blurPx > 1.0);
      assert.equal(next.distortionStrength, 0, 'Settled neighbor must return crisp without optical warp');
      assert.equal(prev.distortionStrength, 0, 'Settled neighbor must return crisp without optical warp');
      assert.ok(next.zIndex < focused.zIndex && prev.zIndex < focused.zIndex);

      // Mid-transit surface optical wave & RGB aberration driver peaks smoothly while yPx stays 0
      const midTransit = computeGalleryPanelPose(nextIdx, activeIdx + 0.5, config, total);
      assert.equal(midTransit.yPx, 0);
      assert.equal(midTransit.rotateZDeg, 0);
      assert.ok(midTransit.distortionStrength > 0.9, 'Surface optical wave distortion should peak mid-transit');
      assert.ok(midTransit.signedMotion > 0.9);

      // Reverse-direction determinism
      computeGalleryPanelPose(activeIdx, activeIdx + 1.45, config, total);
      const revFocused = computeGalleryPanelPose(activeIdx, activeIdx, config, total);
      assert.deepEqual(revFocused, focused);
    }
  }
});

test('TYPOGRAPHIC BARCODE center rhythm spans [0, 1] with dense unstructured permanent cuts, boundary glitch signals, and strictly monotonic left-to-right clip progress', () => {
  // Starts and ends cleanly with separating transparent slits against the solid typographic ends
  const firstSlit = CENTER_GLITCH_SLITS[0];
  const lastSlit = CENTER_GLITCH_SLITS[CENTER_GLITCH_SLITS.length - 1];
  assert.equal(firstSlit.x, 0);
  assert.ok(Math.abs(lastSlit.x + lastSlit.width - 1) < 1e-6);

  // Dense, genuinely unstructured asymmetric rhythm (50 cuts, huge spread between slivers and monoliths, hairlines and wide voids)
  assert.ok(CENTER_GLITCH_SLITS.length >= 44 && CENTER_GLITCH_SLITS.length <= 58);
  const slabWidths = EDITORIAL_BAR_SLABS.map((s) => s.width);
  const gapWidths = CENTER_GLITCH_SLITS.map((s) => s.width);
  const uniqueSlabWidths = new Set(slabWidths.map((w) => Number(w.toFixed(5))));
  assert.ok(uniqueSlabWidths.size >= 20, 'Expected highly varied dense unstructured slab widths');
  assert.ok(Math.max(...slabWidths) / Math.min(...slabWidths) >= 18, 'Expected dramatic sliver-to-monolith slab contrast');
  assert.ok(Math.max(...gapWidths) / Math.min(...gapWidths) >= 10, 'Expected dramatic hairline-to-void gap contrast');

  // Strict non-overlapping left-to-right slab order
  for (let i = 1; i < EDITORIAL_BAR_SLABS.length; i += 1) {
    assert.ok(EDITORIAL_BAR_SLABS[i].x >= EDITORIAL_BAR_SLABS[i - 1].x + EDITORIAL_BAR_SLABS[i - 1].width - 1e-6);
  }

  // Exact checkpoints: 0%, 15%, 50%, 85%, 100%
  assert.equal(computeRightClipInsetPercent(0), 100);
  assert.equal(computeProgressClipPath(0), 'inset(0 100.000% 0 0)');
  assert.ok(Math.abs(computeRightClipInsetPercent(0.15) - 85) < 1e-9);
  assert.ok(Math.abs(computeRightClipInsetPercent(0.5) - 50) < 1e-9);
  assert.ok(Math.abs(computeRightClipInsetPercent(0.85) - 15) < 1e-9);
  assert.equal(computeRightClipInsetPercent(1), 0);

  // 5-stage narrative phase boundaries with default fallback (0.09 -> 0.91)
  assert.equal(computeIndicatorPhase(0.02), 'left-cap');
  assert.equal(computeIndicatorPhase(0.08), 'fracture-glitch'); // already glitching BEFORE leaving solid cap!
  assert.equal(computeIndicatorPhase(0.5), 'fragmented');
  assert.equal(computeIndicatorPhase(0.89), 'recover-glitch'); // glitching right into solid right cap!
  assert.equal(computeIndicatorPhase(0.97), 'solid-out');

  // Dynamic desktop row boundaries (e.g. LEADERSHIP 2026: left=0.064, right=0.964)
  const desktopBounds = { leftBoundary: 0.064, rightBoundary: 0.964 };
  assert.equal(computeIndicatorPhase(0.05, desktopBounds), 'fracture-glitch');
  assert.equal(computeIndicatorPhase(0.5, desktopBounds), 'fragmented');
  assert.equal(computeIndicatorPhase(0.95, desktopBounds), 'recover-glitch');
  assert.equal(computeIndicatorPhase(0.995, desktopBounds), 'solid-out');

  // Glitch pulse stays strictly 0 in the fragmented middle and at outer edges
  for (const p of [0, 0.01, 0.5, 0.99, 1]) {
    for (let i = 0; i < CENTER_GLITCH_SLITS.length; i += 1) {
      assert.equal(computeCenterSlitBridgeOpacity(i, p), 0, `Slit ${i} pulse must be 0 at progress ${p}`);
    }
  }

  // Monotonic clamping
  assert.equal(clampProgress01(-0.5), 0);
  assert.equal(clampProgress01(1.5), 1);
  assert.equal(clampProgress01(Number.NaN), 0);
  let prevInset = 100;
  for (let step = 1; step <= 100; step += 1) {
    const inset = computeRightClipInsetPercent(step / 100);
    assert.ok(inset < prevInset);
    prevInset = inset;
  }

  // Full-indicator glitch stays strictly inactive/calm across the fragmented middle and outer edges
  for (const p of [0, 0.01, 0.25, 0.5, 0.72, 0.98, 1]) {
    const rest = computeFullRowGlitch(p);
    assert.equal(rest.active, false);
    assert.equal(rest.role, 'none');
    assert.equal(rest.xShiftPx, 0);
    assert.equal(rest.skewDeg, 0);
    assert.equal(rest.chromaticOffsetPx, 0);
    assert.equal(rest.chromaticOpacity, 0);
    assert.equal(rest.barOpacity, 1);
    assert.equal(rest.tearLineOpacity, 0);
    assert.equal(rest.secondaryTearOpacity, 0);
  }

  // Pre-fracture glitch fires while STILL SOLID before entering center cuts
  const fracturePrePeak = computeFullRowGlitch(0.055, desktopBounds);
  assert.equal(fracturePrePeak.active, true);
  assert.equal(fracturePrePeak.role, 'fracture');
  assert.equal(fracturePrePeak.xShiftPx, 0);
  assert.equal(fracturePrePeak.skewDeg, 0);
  assert.ok(Math.abs(fracturePrePeak.chromaticOffsetPx) > 0 && fracturePrePeak.chromaticOpacity > 0);
  assert.ok(fracturePrePeak.tearLineOpacity > 0);

  // Recovery glitch fires RIGHT at the boundary approaching the solid year cap
  const recoverPeak = computeFullRowGlitch(0.95, desktopBounds);
  assert.equal(recoverPeak.active, true);
  assert.equal(recoverPeak.role, 'recover');
  assert.ok(Math.abs(recoverPeak.chromaticOffsetPx) > 0 && recoverPeak.chromaticOpacity > 0);
  assert.ok(recoverPeak.tearLineOpacity > 0);
});


