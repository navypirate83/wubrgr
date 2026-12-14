/* =====================================================================
   THE SCANNER CAMERA: ANDROID (the part that really uses the camera)
   NOTE: this file is NOT loaded when the Scan screen opens. ScannerCamera.native.tsx (the thin front door) loads it
   only when the camera is actually switched on, so a problem inside the camera library can no longer take the
   whole app down just from opening the Scan tab, and "Choose a photo" works without it.
   Shows the phone's rear camera (react-native-vision-camera) with a card-shaped
   guide on top. When you tap the round button it takes a full-size photo,
   works out which part of the photo is under the guide, and gives that to
   Google's text reader (ML Kit, through our own small add-on; see
   lib/scanner/ocr/ocr.native.ts). The reading goes to the scan screen exactly
   like the website's does, so everything after it (finding the card, the
   confirm sheet, the stack list) is shared.
   TRACK CARD (the button at the top, on to begin with): no lining up. The card is found wherever it is in the live picture,
   an outline is drawn round it, and once it has held still a photo is taken and the card is cut out of it flat and read
   (see useCardTracking.native.ts for the looking, and scanTracked below for the reading). Switch it off to line the card
   up in the corner guide instead. NEW, not yet tried on a phone.
   LENSES: a row of small buttons on the picture itself (like "0.6x  1x  2x") sets the zoom level, and the
   phone swaps to its ultra-wide or zoom lens by itself as the level changes, so the change is seen live.
   On a phone that lists its lenses as separate cameras, a button opens that camera instead (see core/lenses.ts).
   You can also pinch to zoom, tap to focus, turn the torch on, or pick a photo
   of a card from the phone ("Choose a photo").
   The camera is switched off whenever you leave the Scan tab or the app goes to
   the background, so it doesn't drain the battery.
   AUTO SCAN (the button at the top): the camera takes a photo again and again by itself.
   Each look only reads the title bar (quick). When a real card's name is seen in the guide
   the same title has been read twice in a row (so a card still sliding in, or blurred, is skipped until
   it settles; see core/frameAgree.ts) the rest is read and the card is scanned, then nothing more happens until the card has been
   taken away (a couple of looks with no card), so one card isn't scanned over and over.
   Together with Stack mode this is hands-free: slide the next card into the guide and it's added.
   Older cards get their clues read (set symbol, artwork and border colour) only when the
   scan needs them (see core/readPlan.ts), the same as on the website.
   NOT READING THE SAME THING TWICE (Auto scan): each look is squeezed to a tiny grey signature of the guide
   area (core/frameChange.ts) and compared with the scene at the last real reading. If nothing has changed,
   and the answer last time can't have changed either (the card that was just scanned is still sitting there,
   or the guide is still empty), the text reading is skipped for that look. A different card put down where
   the scanned one was (its title clearly different, read the same twice) allows the next scan without the
   first card having to leave. Any doubt (the signature can't be made, or 8 skipped looks in a row) means
   the look is read as normal.
   SCAN QUEUE (Stack mode): the screen says "queue" and the camera stops waiting for each card to be
   worked out. Once a card has been READ (the text reader), the photo goes to the scan screen to be
   worked out and the camera is free for the next card straight away; up to a few cards can be
   waiting at once (MAX_WAITING). Each photo is kept until the screen has finished with it, then deleted.
   If that many are already waiting, the button says so and the camera holds back until one finishes.
   SPEED: photos are taken in the quick mode (where the phone has it) at about 5 megapixels (PHOTO_TARGET in
   core/liveFrames.ts works out why that is still plenty for the small print), and every scan notes how long each
   step took (shown after the scan).
   LIVE FRAMES (switched OFF until the new Android build has been tried; see useLiveFrames.native.ts): instead of
   taking a full photo for every Auto scan look, the camera can borrow a picture from its live preview, which is
   much quicker. The looks (has anything changed? is a card there? what is its title?) use frames; the real reading
   of a card still uses a photo (its small print and set symbol are read better from a photo) unless
   READ_CARDS_FROM_FRAMES is also on. Frames are used only after a check against a real photo has shown they come
   out the right way up, and any trouble at all (no frame, wrong shape, too small, a camera error) quietly goes
   back to taking photos, as before. The sums and safety rules are in core/liveFrames.ts (with tests).
   FINDING THE CARD IN THE PHOTO (NEW, needs a build with the add-on's flattenCard; older builds skip it): the card is first read from
   the box the guide (or, for a chosen photo, the middle of the picture) marks out. If that read makes little sense (no real card
   name, no real set and number: see core/cardCuts.ts), the card is looked for in the whole photo with the same edge-and-shape finder
   the website uses (core/shapeFinder.ts), cut out flat by the add-on (so a tilted or off-centre card, or one smaller than the
   guide, is read from the right place), and read again. The cut-out is tried as found, with the border put back (a dark border can be
   missed, taking the collector number's strip with it), and both upside down; the read that makes the most sense is kept. A chosen
   photo is always checked this way unless the first read was already perfect, since the card there is rarely where the middle box is.
   SAFETY NET: if the camera can't be set up with the chosen photo settings (an error from the camera), the photo taker is
   remade with the camera library's own plain settings and tried again once, instead of leaving a dead screen. Each step the
   camera reaches is also written in the crash trail (lib/scanner/crashTrail.ts) so a crash can be traced afterwards.
   Nothing from the website's camera (video, canvas) is used here.
   ===================================================================== */

import { ROUND } from '@/theme/radius';
import { FONT } from '@/theme/fonts';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Linking, Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useFocusEffect } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Camera, useCameraDevice, useCameraDevices, useCameraPermission, usePhotoOutput, type CameraRef } from 'react-native-vision-camera';
import { useColors } from '@/hooks/useTheme';
import { canCutOutCards, cardOcr, cardSignature, cutOutCard, finishPhoto, photoSize, readCardPhoto, readTitleOnly, wholePhotoGray } from '@/lib/scanner/ocr/ocr.native';
import { FOUND_SCORE, FULL_SCORE, readingScore } from '@/lib/scanner/core/cardCuts';
import { findCardByShape } from '@/lib/scanner/core/shapeFinder';
import { cutOutTries, flatHeight, grayToRgba } from '@/lib/scanner/core/photoCard';
import { parseInfoLine } from '@/lib/scanner/core/infoLine';
import { aiModel } from '@/lib/scanner/ai/aiModel';
import { aiCardPicturesNative } from '@/lib/scanner/ai/aiPhoto.native';
import { getScanOptions } from '@/lib/scanner/scanSettings';
import type { ScanReading } from '@/lib/scanner/core/scannerTypes';
import { CARD_ASPECT } from '@/lib/scanner/core/scannerTypes';
import { cardInPickedPhoto, clampBox, guideInPhoto, viewQuadInPhoto, type Fractions, type Rect } from '@/lib/scanner/core/cardInPhoto';
import type { Quad } from '@/lib/scanner/core/perspective';
import {
  INFO_CAP_MM, NEW_TRUST, PHOTO_TARGET, TITLE_CAP_MM,
  bigEnoughFor, framesReady, judgeFrameTurn, needsCheck, sameShape, trustAfterCheck, trustAfterGrab, type FrameTrust,
} from '@/lib/scanner/core/liveFrames';
import { titlesAgree, titlesClearlyDiffer } from '@/lib/scanner/core/frameAgree';
import { sameFrame } from '@/lib/scanner/core/frameChange';
import { findCamera, lensChoices, mainCamera, type LensChoice } from '@/lib/scanner/core/lenses';
import { mark, markCameraRunning, markCleanExit } from '@/lib/scanner/crashTrail';
import type { ScannerCameraProps } from './scannerCameraTypes';
import { READ_CARDS_FROM_FRAMES, useLiveFrames } from './useLiveFrames.native';
import { useCardTracking } from './useCardTracking.native';
import TrackOutline from './TrackOutline';

// The card shape on the screen (as a share of the camera area's height, and never wider than this share of its width)
// These match the website's guide so the two look the same
const GUIDE_HEIGHT = 0.96;
const GUIDE_WIDTH = 0.82;
// The room kept free along the bottom for the hint and the buttons
const BOTTOM_ROOM = 150;
// Auto scan: the wait between one look and the next, and how many looks in a row with no
// card it takes to count the card as taken away
const LOOK_PAUSE_MS = 120;
const GONE_LOOKS = 2;
// Auto scan: after this many looks in a row skipped because nothing had changed, the next one is read anyway
const MAX_SKIPS = 8;
// The scan queue: how many cards may be waiting to be worked out at once (each one keeps its photo until
// it's done, so this is kept small)
const MAX_WAITING = 3;
// (The photo size asked for is PHOTO_TARGET, in core/liveFrames.ts, where the numbers behind it are worked out.)
// One look at the camera: the file (a photo or a frame), where the card is in it, how long it took to get, and which it is
type Look = { path: string; card: Fractions; ms: number; key: 'photo' | 'frame' };
// Where the guide is on the screen: the camera area and the card-shaped box in it (in screen pixels)
type GuideView = { area: { w: number; h: number }; guide: Rect };
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
// Where the phone remembers that Track card was switched off (the same name the website uses in the browser)
const TRACK_KEY = 'wubrgr.scanner.track';

// What this file's camera takes: what every camera takes, plus whether to start with the plain photo settings
// (the front door says yes after the app closed by itself last time, as the quick settings are a suspect)
// Start with the camera library's plain photo settings (see the note by usePhotoOutput below).
// NOW false: the quick photo settings (about 5 megapixels, quick mode) are used from the start, because the plain
// settings take a full-size, best-quality photo every time and that is the slowest part of a scan. The Scanner crash
// that put this switch here was found to be something else (the SQLite add-on, fixed in an earlier build). If the
// camera ever reports an error with the quick settings it is remade with the plain ones by itself (plainPhoto below), and
// after the app closes by itself the front door starts the camera plain (plainFromStart), so a bad phone cannot get stuck.
const START_WITH_PLAIN_PHOTO = false;

export type ScannerCameraLiveProps = ScannerCameraProps & { plainFromStart?: boolean };

export default function ScannerCameraLive({ onReading, message, bar, paused, looksLikeName, readingSense, queue, plainFromStart }: ScannerCameraLiveProps) {
  const colors = useColors();
  const { hasPermission, canRequestPermission, requestPermission } = useCameraPermission();
  const defaultDevice = useCameraDevice('back');
  // Every camera the phone has, and the lens button the person picked (none = the main camera at 1x).
  // A button is a camera AND a zoom level on it (see core/lenses.ts for why).
  const allDevices = useCameraDevices();
  const [lensId, setLensId] = useState<string | null>(null);
  const lenses = lensChoices(allDevices, defaultDevice?.id ?? null);
  const pickedLens = lenses.find((l) => l.id === lensId) ?? null;
  // The camera to use: the picked button's camera if the phone still has it, otherwise the main back camera
  const device = findCamera(allDevices, pickedLens?.deviceId ?? null) ?? mainCamera(allDevices, defaultDevice?.id ?? null) ?? defaultDevice;
  // Which button is lit: the picked one, or (before anything is picked) this camera's 1x button
  const litLens = pickedLens?.id ?? lenses.find((l) => l.deviceId === device?.id && l.zoom === 1)?.id ?? null;
  // The camera on the screen (to set its zoom), and the zoom level the lit button asks for. The level is kept in a
  // note-to-self too, because it is put back each time the camera starts again (a restarted camera begins at 1x).
  const cameraRef = useRef<CameraRef>(null);
  const wantedZoom = useRef(1);
  wantedZoom.current = pickedLens?.zoom ?? 1;
  // The photo taker. Speed matters more than the last bit of quality: about 5 megapixels (4:3, like the
  // live picture) is plenty for the small print (see PHOTO_TARGET), and the quick mode and a little more JPEG
  // squeezing make each photo come back much sooner than a full-size, best-quality one.
  // The quick mode only exists on phones whose camera supports it (the camera library throws an error, which
  // closes the app, when it's asked for on one that doesn't), so ask the phone first and use the middle
  // setting ("balanced") when it can't.
  // "plainPhoto" turns true if the camera reports an error while set up with these settings: the photo taker is then
  // remade with the camera library's own plain defaults (its most tried and tested settings) and tried once more.
  // The photo taker starts with the quick settings now (START_WITH_PLAIN_PHOTO is false): the Scanner once closed the whole
  // app on a phone and these settings were a suspect, but the cause was later found elsewhere. If it ever happens again the
  // front door starts the camera with the plain defaults (plainFromStart), and a camera error remakes it plain.
  const [plainPhoto, setPlainPhoto] = useState(START_WITH_PLAIN_PHOTO || !!plainFromStart);
  const photoOutput = usePhotoOutput(plainPhoto ? {} : {
    targetResolution: PHOTO_TARGET,
    qualityPrioritization: device?.supportsSpeedQualityPrioritization ? 'speed' : 'balanced',
    quality: 0.85,
  });
  // The live frames (see useLiveFrames.native.ts): does nothing at all while its switch is off. "framesNow" is a
  // note-to-self that always holds the newest version, because the Auto scan loop below lives on past renders.
  const frames = useLiveFrames();
  const framesNow = useRef(frames);
  framesNow.current = frames;
  // What has been learned about whether frames can be trusted (see core/liveFrames.ts), and the size and shape of the
  // last real photo (a frame must have the same shape to be used)
  const trust = useRef<FrameTrust>(NEW_TRUST);
  const stillShape = useRef<{ w: number; h: number } | null>(null);
  // The camera's list of outputs: the photo taker, plus the live-frame output while frames are in use
  const outputs = useMemo(() => (frames.output ? [photoOutput, frames.output] : [photoOutput]), [photoOutput, frames.output]);
  const [area, setArea] = useState({ w: 0, h: 0 });
  const [torchOn, setTorchOn] = useState(false);
  // LENS SWITCHING. While a new lens is being switched to, "pendingLens" holds its id (the camera is then not used for
  // photos), "pendingRef" is the same note for code that lives on past renders, and "lensBefore" is the lens to go back to
  // if the new one can't be used. Every step goes in the crash trail, so a crash can be traced.
  const [pendingLens, setPendingLens] = useState<string | null>(null);
  const pendingRef = useRef<string | null>(null);
  const lensBefore = useRef<string | null>(null);
  // If the new lens neither starts nor reports an error within a few seconds, treat it as failed and go back
  useEffect(() => {
    if (!pendingLens) return;
    const timer = setTimeout(() => endSwitch('no answer from the new lens after 6 seconds'), 6000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pendingLens]);
  const [busy, setBusy] = useState(false);
  const [hint, setHint] = useState('');
  // Auto scan: on or off, and whether a card is being looked at right now (for the hint)
  const [auto, setAuto] = useState(false);
  // Track card: on to begin with (so the card never has to be lined up), unless it was switched off on this phone before,
  // which is remembered. After the app closed by itself last time it starts off, in case Track was the cause.
  const [track, setTrack] = useState(!plainFromStart);
  useEffect(() => {
    AsyncStorage.getItem(TRACK_KEY).then((saved) => { if (saved === '0') setTrack(false); }).catch(() => { /* not remembered: it stays as it started */ });
  }, []);
  const [seeing, setSeeing] = useState(false);
  // How many cards are waiting to be worked out in the scan queue right now (a note-to-self, not something
  // the screen draws, so changing it doesn't redraw anything)
  const waiting = useRef(0);
  // Whether this tab is the one being looked at, and whether the app is in front (the camera runs only then)
  const [focused, setFocused] = useState(true);
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');

  // Write the steps reached in the crash trail: leaving the tab is a normal exit, coming back starts the trail going again
  useFocusEffect(useCallback(() => {
    setFocused(true);
    mark('scan tab in front');
    return () => { setFocused(false); markCleanExit(); };
  }, []));
  useEffect(() => { mark(hasPermission ? 'camera permission ok' : 'camera permission not given yet'); }, [hasPermission]);
  useEffect(() => { mark(device ? `camera found (${device.type ?? 'unknown'})` : 'no camera found yet'); }, [device?.id]);
  // The camera picture is only put on the screen once there is permission and a camera (see the early return below)
  const cameraShown = hasPermission && !!device;
  useEffect(() => { if (cameraShown) mark('camera view mounted'); }, [cameraShown]);
  useEffect(() => {
    const watch = AppState.addEventListener('change', (state) => setAppActive(state === 'active'));
    return () => watch.remove();
  }, []);

  // Ask for the camera the first time this screen opens
  useEffect(() => {
    if (!hasPermission && canRequestPermission) requestPermission().catch(() => { /* the screen shows the words below */ });
  }, [hasPermission, canRequestPermission, requestPermission]);
  // Check the text reader add-on is in this build (it says so if not)
  useEffect(() => { cardOcr.warmUp().catch((err: Error) => setHint(err.message)); }, []);

  /* ----- where the guide is on the screen ----- */

  // A card-shaped box, centred (in the camera area's own pixels)
  const guide = (() => {
    const free = Math.max(0, area.h - BOTTOM_ROOM);
    const h = Math.min(free * GUIDE_HEIGHT, (area.w * GUIDE_WIDTH) / CARD_ASPECT);
    const w = h * CARD_ASPECT;
    return { x: (area.w - w) / 2, y: (free - h) / 2 + 8, w, h };
  })();

  /* ----- scanning ----- */

  // Take a full photo and work out where the guide is in it
  async function takeStill(view: GuideView): Promise<Look> {
    const startedAt = Date.now();
    mark('taking a photo');
    const photo = await photoOutput.capturePhotoToFile({ enableShutterSound: false }, {});
    const ms = Date.now() - startedAt;
    mark('photo taken');
    try {
      const [width, height] = await photoSize(photo.filePath);
      // (remembered: a live frame must have this same shape to be used)
      stillShape.current = { w: width, h: height };
      return { path: photo.filePath, card: guideInPhoto(view.area, view.guide, { w: width, h: height }), ms, key: 'photo' };
    } catch (err) {
      await finishPhoto(photo.filePath, true);
      throw err;
    }
  }

  // Note whether getting a frame worked. Several failures in a row, and frames are given up on (photos are used instead).
  function noteGrab(ok: boolean) {
    trust.current = trustAfterGrab(trust.current, ok);
    if (trust.current.off) framesNow.current.giveUp();
  }

  // Take the next live frame and work out where the guide is in it. Gives null (and the caller takes a photo) if there is
  // no frame, if its shape is not the photo's shape (the guide would not line up), or if it is too small for the text
  // to be read ("forReading": the small print of the info line; otherwise just the big title letters). Never throws.
  async function takeFrame(view: GuideView, extraTurn: 0 | 180, forReading: boolean): Promise<Look | null> {
    const shape = stillShape.current;
    if (!framesNow.current.output || !shape) return null;
    const got = await framesNow.current.grab(extraTurn);
    if (!got) { noteGrab(false); return null; }
    try {
      const [width, height] = await photoSize(got.path);
      const card = guideInPhoto(view.area, view.guide, { w: width, h: height });
      if (!sameShape({ w: width, h: height }, shape) || !bigEnoughFor(width, card[2], TITLE_CAP_MM)) {
        await finishPhoto(got.path, true);
        noteGrab(false);
        return null;
      }
      // Fine for the title but too small for the info line: not a fault, a photo is just needed for the reading
      if (forReading && !bigEnoughFor(width, card[2], INFO_CAP_MM)) {
        await finishPhoto(got.path, true);
        return null;
      }
      noteGrab(true);
      return { path: got.path, card, ms: got.ms, key: 'frame' };
    } catch {
      await finishPhoto(got.path, true);
      noteGrab(false);
      return null;
    }
  }

  // One look at the camera: a live frame if frames are in use and have been checked (and allowed for this purpose),
  // otherwise a full photo. "purpose" is "look" (the repeated Auto scan looks) or "read" (a card to be read for real).
  async function takeLook(view: GuideView, purpose: 'look' | 'read'): Promise<Look> {
    if (framesReady(trust.current) && (purpose === 'look' || READ_CARDS_FROM_FRAMES)) {
      const frame = await takeFrame(view, trust.current.checkedExtra ?? 0, purpose === 'read');
      if (frame) return frame;
    }
    return takeStill(view);
  }

  // Frames are not trusted until they are checked against a real photo: take a frame right after a photo, squeeze both
  // to tiny grey signatures and see whether the frame matches the photo as it is or turned half a turn (see
  // judgeFrameTurn). A scene with too little in it (an empty table) can't tell, so the check is tried again on a
  // later look. Never throws.
  async function checkFrames(view: GuideView, photoSignature: Uint8Array | null) {
    if (!framesNow.current.output || !needsCheck(trust.current) || !photoSignature) return;
    try {
      const frame = await takeFrame(view, 0, false);
      if (!frame) return;
      try {
        const frameSignature = await cardSignature(frame.path, frame.card);
        trust.current = trustAfterCheck(trust.current, judgeFrameTurn(frameSignature, photoSignature));
        if (trust.current.off) framesNow.current.giveUp();
      } finally {
        await finishPhoto(frame.path, true);
      }
    } catch { /* the check is simply tried again on a later look */ }
  }

  // Read the card in a photo (or frame) file and hand the reading over. "card" is where the card is in it,
  // "fresh" is whether the camera just took it (its file is then deleted afterwards).
  // "shotMs" is how long the camera took to get it (for the timings shown after the scan) and "key" says whether
  // it was a photo or a frame. A card read from a FRAME whose name does not come out as a real card name is read
  // again from a real photo, so a rough frame can never make a scan worse than before.
  // How much sense a reading makes (core/cardCuts.ts): the scan screen asks the catalogue (is the title a real card's name? are the set
  // and number a real printing?); without that, a rougher answer from whether the title looks like a name and a number was read.
  async function scoreOf(reading: ScanReading): Promise<number> {
    if (readingSense) { try { return await readingSense(reading); } catch { /* the rougher answer below */ } }
    const nameLike = looksLikeName ? looksLikeName(reading.nameText) : reading.nameText.trim().length >= 3;
    return readingScore({ name: nameLike ? 'real' : 'no', printingExists: false, setIsReal: false, numberWasRead: parseInfoLine(reading.infoText).collectorNumber !== null });
  }

  // When the read from the guide's box (or the middle of a chosen photo) makes little sense, look for the card in the whole photo, cut it
  // out flat, and read that. Gives the new picture file and its reading when one made MORE sense than "first", otherwise null (and the
  // photo is left as it was). "level": 'always' also tries when the first read had a name but no set and number (a chosen photo);
  // 'weak' only when it had neither. Never throws: any trouble just means the first read is used.
  async function findCardInPhoto(path: string, first: ScanReading, level: 'weak' | 'always'): Promise<{ path: string; reading: ScanReading } | null> {
    try {
      if (!canCutOutCards()) return null;
      let bestScore = await scoreOf(first);
      if (bestScore >= (level === 'always' ? FULL_SCORE : FOUND_SCORE)) return null;
      mark('looking for the card in the photo');
      const gray = await wholePhotoGray(path, 640);
      if (!gray) return null;
      const quad = findCardByShape(grayToRgba(gray), Math.max(gray.width, gray.height));
      if (!quad) return null;
      return (await readCutOuts(path, cutOutTries(quad), bestScore)).best;
    } catch {
      return null;
    }
  }

  // Cut the card out of the photo flat at each of these sets of corners in turn (shares of the photo), read each cut-out, and give
  // back the one whose text makes the most sense, if it beats "bestScore" (the score to beat), with the best score so far. The
  // cut-out that is given back is a new picture file, the caller's to delete; the others are deleted here.
  async function readCutOuts(path: string, tries: Quad[], bestScore: number): Promise<{ best: { path: string; reading: ScanReading } | null; score: number }> {
    const [width, height] = await photoSize(path);
    let best: { path: string; reading: ScanReading } | null = null;
    for (let i = 0; i < tries.length; i++) {
      const flat = await cutOutCard(path, tries[i], flatHeight(tries[i], { w: width, h: height }));
      if (!flat) continue;
      let reading: ScanReading;
      try { reading = await readCardPhoto(flat, [0, 0, 1, 1], looksLikeName); } catch { await finishPhoto(flat, true); continue; }
      const score = await scoreOf(reading);
      if (score > bestScore) {
        if (best) await finishPhoto(best.path, true);
        best = { path: flat, reading };
        bestScore = score;
      } else {
        await finishPhoto(flat, true);
      }
      // Stop when this one is perfect, or (after each pair: as found + border put back) when one has a real name or printing
      if (bestScore >= FULL_SCORE || (i % 2 === 1 && bestScore >= FOUND_SCORE)) break;
    }
    return { best, score: bestScore };
  }

  // Give a finished reading to the scan screen, with its picture file. "card" is where the card is in that file and "flat" says the
  // file IS the card (a cut-out). The file is deleted once the reading has been worked out (the extra clues are read from it then).
  // Gives back a promise of the screen's answer (true: read, false: nothing could be read). With the queue on, the caller should
  // NOT wait for it: the camera is free for the next card meanwhile.
  function handOver(reading: ScanReading, path: string, card: Fractions, fresh: boolean, flat: boolean, shotMs: number | undefined, key: 'photo' | 'frame'): Promise<boolean | void> {
    // With "AI art matching" on (and the AI files and model here), leave a way to make the colour card pictures the AI looks at. It does its
    // slow work only if the scan turns out to need it.
    if (getScanOptions().aiArt && aiModel.available) {
      reading.aiPictures = () => aiCardPicturesNative(path, card, flat);
    }
    if (shotMs !== undefined) reading.timings = { [key]: shotMs, ...reading.timings };
    // The queue: the screen works the card out in the background
    if (queue) return startInQueue(onReading, reading, path, fresh);
    // No queue: the answer is the screen's, and the file goes when it has answered (or failed)
    return Promise.resolve()
      .then(() => onReading(reading))
      .finally(() => finishPhoto(path, fresh).catch(() => { /* the photo is only a temporary file */ }));
  }

  // TRACK CARD: scan the card Track is following. "viewQuad" is its corners on the screen (shares of the camera area). A full photo
  // is taken, the same corners are worked out in the photo, and the card is cut out flat there and read (as found, with the border
  // put back, and both upside down: the read that makes the most sense wins, as everywhere else). If none of those reads a real
  // card, the card is looked for again in the photo itself (finer than the small live picture), and as a last resort the plain box
  // round the corners is read. The answer is passed back to Track, which looks again by itself if nothing could be read.
  // Note on a reading how fast Track was looking just before this scan (shown with the timings, when they are switched on)
  function withLookRate(reading: ScanReading) {
    const rate = trackingNow.current?.lookRate();
    if (rate !== null && rate !== undefined) reading.timings = { ...reading.timings, lookRate: rate };
  }

  async function scanTracked(viewQuad: Quad) {
    const now = live.current;
    // Not now (something is being read, or is open over the camera, or the queue is full): Track tries again in a moment
    if (now.busy || now.paused || pendingRef.current || now.area.w === 0 || (now.queue && waiting.current >= MAX_WAITING)) {
      trackingNow.current?.noteAnswer(false);
      return;
    }
    setBusy(true);
    setHint('');
    // The photo, until it has been handed over or deleted
    let photo = '';
    try {
      const still = await takeStill({ area: now.area, guide: now.guide });
      photo = still.path;
      const [width, height] = await photoSize(photo);
      const inPhoto = viewQuadInPhoto(now.area, viewQuad, { w: width, h: height });
      let best: { path: string; reading: ScanReading } | null = null;
      if (canCutOutCards()) {
        mark('track card: cutting the card out');
        const first = await readCutOuts(photo, cutOutTries(inPhoto), -1);
        best = first.best;
        if (first.score < FOUND_SCORE) {
          try {
            const gray = await wholePhotoGray(photo, 640);
            const found = gray ? findCardByShape(grayToRgba(gray), Math.max(gray.width, gray.height)) : null;
            const second = found ? await readCutOuts(photo, cutOutTries(found), first.score) : null;
            if (second?.best) {
              if (best) await finishPhoto(best.path, true);
              best = second.best;
            }
          } catch { /* the first cut-out is used */ }
        }
      }
      let answer: Promise<boolean | void>;
      if (best) {
        // The cut-out is the card now; the photo is let go
        await finishPhoto(photo, true);
        photo = '';
        withLookRate(best.reading);
        answer = handOver(best.reading, best.path, [0, 0, 1, 1], true, true, still.ms, 'photo');
      } else {
        // No cut-out could be made: read the upright box round the corners
        const xs = inPhoto.map((p) => p.x);
        const ys = inPhoto.map((p) => p.y);
        const box = clampBox([Math.min(...xs), Math.min(...ys), Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)]);
        const reading = await readCardPhoto(photo, box, looksLikeName);
        const path = photo;
        photo = '';
        withLookRate(reading);
        answer = handOver(reading, path, box, true, false, still.ms, 'photo');
      }
      answer.then((read) => trackingNow.current?.noteAnswer(read), () => { /* shown below, or the screen's to show */ });
      if (!now.queue) await answer;
    } catch (err) {
      setHint((err as Error).message || 'The card could not be read.');
    } finally {
      if (photo) await finishPhoto(photo, true).catch(() => undefined);
      setBusy(false);
    }
  }

  async function scanPhoto(path: string, card: Fractions, fresh: boolean, shotMs?: number, key: 'photo' | 'frame' = 'photo', find: 'weak' | 'always' = 'weak') {
    // True once the photo has been given to the queue, which then deletes it when it's finished with it
    let handedOver = false;
    // The file the reading finally comes from (a photo taken instead, if the frame was no good), and where the card is in it
    let usePath = path;
    let useCard = card;
    try {
      let reading = await readCardPhoto(path, card, looksLikeName);
      if (key === 'frame' && looksLikeName && !looksLikeName(reading.nameText)) {
        const now = live.current;
        const still = await takeStill({ area: now.area, guide: now.guide });
        usePath = still.path;
        useCard = still.card;
        await finishPhoto(path, fresh);
        reading = await readCardPhoto(still.path, still.card, looksLikeName);
        shotMs = still.ms;
        key = 'photo';
      }
      // The card may not be where the box was: look for it in the photo if the read makes little sense
      const found = await findCardInPhoto(usePath, reading, find);
      if (found) {
        // The picture file that was cut out is ours to delete when the scan is done; the original photo is let go now
        await finishPhoto(usePath, fresh);
        usePath = found.path;
        useCard = [0, 0, 1, 1];
        fresh = true;
        reading = found.reading;
      }
      // Hand the reading over (see handOver): from here the file is deleted for us when the reading has been worked out. With the
      // queue the camera is free for the next card at once; without it, wait for the answer.
      const answer = handOver(reading, usePath, useCard, fresh, !!found, shotMs, key);
      handedOver = true;
      if (!queue) await answer;
    } finally {
      if (!handedOver) await finishPhoto(usePath, fresh);
    }
  }

  // Give a reading to the screen to work out without waiting for the answer. The photo is kept until
  // the screen has finished (its extra clues are read from it), then deleted. While it's being worked
  // out it counts as waiting (see MAX_WAITING).
  // Gives back a promise of the screen's answer (true: read, false: nothing could be read, nothing: not known), which never fails.
  function startInQueue(handler: ScannerCameraProps['onReading'], reading: Parameters<ScannerCameraProps['onReading']>[0], path: string, fresh: boolean): Promise<boolean | void> {
    waiting.current += 1;
    return Promise.resolve()
      .then(() => handler(reading))
      .catch(() => { /* the screen tells the person about its own problems */ })
      .finally(() => {
        waiting.current -= 1;
        finishPhoto(path, fresh).catch(() => { /* the photo is only a temporary file */ });
      });
  }

  // The round button: take a photo, then read the card under the guide
  async function takePicture() {
    if (busy || paused || !device || auto || pendingLens) return;
    // The queue is full: wait for one of the waiting cards to be finished
    if (queue && waiting.current >= MAX_WAITING) { setHint('Still reading the earlier cards. One moment.'); return; }
    // Track card is following a card: scan that one now, without waiting for it to hold still. (When Track sees no card, the
    // button carries on below: a photo is taken and the card is looked for in it.)
    if (track && tracking.seen) {
      tracking.noteScanned(tracking.seen.quad);
      await scanTracked(tracking.seen.quad);
      return;
    }
    setBusy(true);
    setHint('');
    try {
      // A photo (or, only if READ_CARDS_FROM_FRAMES is on and frames have been checked, a live frame)
      const look = await takeLook({ area, guide }, 'read');
      try {
        // Frames are only checked here when they may be used for this button (otherwise Auto scan does the checking)
        if (READ_CARDS_FROM_FRAMES && look.key === 'photo' && needsCheck(trust.current)) {
          await checkFrames({ area, guide }, await cardSignature(look.path, look.card));
        }
        // 'always': unless the guide's box gave a full read (name, set and number), the card is looked for in the whole photo too,
        // so a card that was not lined up in the corners is still found
        await scanPhoto(look.path, look.card, true, look.ms, look.key, 'always');
      } catch (err) {
        await finishPhoto(look.path, true);
        throw err;
      }
    } catch (err) {
      setHint((err as Error).message || 'The card could not be read.');
    } finally {
      setBusy(false);
    }
  }

  // A photo picked from the phone: the card is the whole picture if it's card-shaped, else the middle of it
  async function choosePhoto() {
    if (busy || paused) return;
    try {
      const picked = await DocumentPicker.getDocumentAsync({ type: 'image/*', copyToCacheDirectory: true });
      if (picked.canceled || !picked.assets?.length) return;
      setBusy(true);
      setHint('');
      // The reader wants a plain file path, not a "file://" address
      const path = decodeURIComponent(picked.assets[0].uri.replace(/^file:\/\//, ''));
      try {
        const [width, height] = await photoSize(path);
        await scanPhoto(path, cardInPickedPhoto({ w: width, h: height }, CARD_ASPECT), false, undefined, 'photo', 'always');
      } catch (err) {
        await finishPhoto(path, false);
        throw err;
      }
    } catch (err) {
      setHint((err as Error).message || 'That picture could not be read.');
    } finally {
      setBusy(false);
    }
  }

  /* ----- Auto scan ----- */

  // The loop below lives on past renders, so it reads the newest values through these notes-to-self
  const live = useRef({ busy, paused: !!paused, area, guide, onReading, looksLikeName, queue: !!queue });
  live.current = { busy, paused: !!paused, area, guide, onReading, looksLikeName, queue: !!queue };
  const running = !!device && hasPermission && focused && appActive;

  useEffect(() => {
    if (!auto || !running) { setSeeing(false); return; }
    let stop = false;
    (async () => {
      let armed = true;   // true until a card has been scanned, and again once it has been taken away
      let missing = 0;    // how many looks in a row found no card
      let lastTitle = ''; // the title read on the look before this one (empty if that look saw no card)
      let handledTitle = '';                   // the title of the card that was scanned (empty until one has been)
      let refSig: Uint8Array | null = null;    // the scene's tiny signature at the last real reading
      let refPresent = false;                  // whether that reading found a card
      let skips = 0;                           // looks in a row skipped because nothing had changed
      while (!stop) {
        const now = live.current;
        // Wait while something else is open over the camera, or a button press is being read
        // (or, with the queue, while as many cards as it holds are still waiting to be worked out)
        if (now.paused || now.busy || now.area.w === 0 || (now.queue && waiting.current >= MAX_WAITING)) { await sleep(300); continue; }
        // The file of this round's look (a photo, or a live frame when frames are in use), and a separate photo
        // taken for the real reading when the look was a frame; both are deleted at the end unless handed over
        let path = '';
        let scanPath = '';
        try {
          const view = { area: now.area, guide: now.guide };
          const look = await takeLook(view, 'look');
          path = look.path;
          const { card } = look;
          // The cheap "has anything changed?" look (see core/frameChange.ts)
          const checkStart = Date.now();
          const sig = await cardSignature(path, card);
          const checkMs = Date.now() - checkStart;
          // After a real photo: a good moment to check that live frames come out the right way up (only does anything
          // while frames are switched on and not yet checked)
          if (look.key === 'photo') await checkFrames(view, sig);
          // Nothing new to read when the scene is the same as at the last reading AND that reading's answer can't have
          // changed: the scanned card is still there (nothing to scan until it changes), or the guide is still empty
          // (still nothing to see). A card waiting for its second agreeing look is never skipped.
          const unchanged = skips < MAX_SKIPS && sameFrame(sig, refSig) && ((!armed && refPresent) || (armed && !refPresent));
          if (unchanged) {
            skips += 1;
            if (!refPresent) {
              setSeeing(false);
              lastTitle = '';
              missing += 1;
              if (missing >= GONE_LOOKS) armed = true;
            }
            await sleep(LOOK_PAUSE_MS);
            continue;
          }
          skips = 0;
          refSig = sig;
          // A quick look first: only the title bar, to see whether a real card is there
          const title = await readTitleOnly(path, card, now.looksLikeName ?? (() => true));
          const present = !!now.looksLikeName && now.looksLikeName(title);
          refPresent = present;
          if (present) {
            missing = 0;
            setSeeing(true);
            // Two looks in a row must read the same title before the card is scanned. A card still sliding in,
            // or blurred, reads differently each time and is skipped until it settles.
            const steady = lastTitle !== '' && titlesAgree(lastTitle, title);
            lastTitle = title;
            // A different card put down where the scanned one was, without a gap: its title is clearly not the
            // scanned card's and has been read the same twice, so the next scan is allowed
            if (!armed && steady && handledTitle !== '' && titlesClearlyDiffer(handledTitle, title)) { armed = true; handledTitle = ''; }
            if (armed && steady && !stop && !live.current.paused) {
              // The card is read from this look, unless the look was a live frame and frames are not allowed for the
              // real reading: then a full photo is taken now (its small print and set symbol read better). If taking
              // it fails, nothing has been marked as scanned yet, so the next look tries again.
              let from = look;
              if (look.key === 'frame' && !READ_CARDS_FROM_FRAMES) {
                from = await takeStill(view);
                scanPath = from.path;
              }
              armed = false;
              handledTitle = title;
              // A card to scan: read the rest (the title isn't read again)
              const reading = await readCardPhoto(from.path, from.card, now.looksLikeName, title);
              reading.timings = {
                ...(look.key === 'frame' ? { frame: look.ms } : {}),
                ...(from.key === 'photo' ? { photo: from.ms } : {}),
                check: checkMs,
                ...reading.timings,
              };
              if (now.queue) {
                // The queue: hand it over and look for the next card; the queue deletes the file when it's done
                startInQueue(live.current.onReading, reading, from.path, true);
                if (from === look) path = ''; else scanPath = '';
              } else {
                await live.current.onReading(reading);
              }
            }
          } else {
            setSeeing(false);
            lastTitle = '';
            missing += 1;
            if (missing >= GONE_LOOKS) armed = true;
          }
        } catch (err) {
          setHint((err as Error).message || 'The camera had a problem.');
          await sleep(1500);
        } finally {
          if (path) await finishPhoto(path, true);
          if (scanPath) await finishPhoto(scanPath, true);
        }
        await sleep(LOOK_PAUSE_MS);
      }
    })();
    return () => { stop = true; };
    // The loop reads everything else through "live", so only these should restart it
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, running, photoOutput]);

  /* ----- Track card ----- */

  // The looking is done by useCardTracking (see that file). It runs while Track is on, the camera is running, Auto scan is off
  // and no lens is being switched to. It calls scanTracked (above) when a card has held still.
  const scanTrackedNow = useRef(scanTracked);
  scanTrackedNow.current = scanTracked;
  const tracking = useCardTracking({
    on: track && !auto && running && !pendingLens,
    camera: cameraRef,
    isBlocked: () => live.current.busy || live.current.paused || live.current.area.w === 0 || (live.current.queue && waiting.current >= MAX_WAITING),
    onHeldStill: (quad) => { scanTrackedNow.current(quad).catch(() => { /* scanTracked shows its own problems */ }); },
    // The live picture cannot be looked at on this phone: switch Track off (for now, not for good) and say so
    onBroken: () => { setTrack(false); setHint('Track card could not look at the camera picture, so it was switched off.'); },
  });
  const trackingNow = useRef(tracking);
  trackingNow.current = tracking;

  // The Track card button: switch, and remember the choice on this phone. Switching it on switches Auto scan off (they are
  // two different ways of scanning by itself).
  function toggleTrack() {
    const next = !track;
    setTrack(next);
    setHint('');
    if (next) { setAuto(false); tracking.reset(); }
    AsyncStorage.setItem(TRACK_KEY, next ? '1' : '0').catch(() => { /* not remembered, that's all */ });
  }

  const onLayout = useCallback((event: LayoutChangeEvent) => {
    setArea({ w: event.nativeEvent.layout.width, h: event.nativeEvent.layout.height });
  }, []);

  /* ----- when there's no camera to show ----- */

  if (!hasPermission || !device) {
    return (
      <View style={styles.noCamera}>
        <Ionicons name="camera-outline" size={44} color={colors.muted} />
        <Text style={[styles.noCameraText, { color: colors.text }]}>
          {!hasPermission
            ? (canRequestPermission
              ? 'The scanner needs your camera to see the cards.'
              : 'The camera is blocked for this app. Turn it on in the phone\'s settings for WUBRG\'r.')
            : 'No camera was found on this phone. You can still choose a photo of a card.'}
        </Text>
        {!hasPermission && (
          <Pressable
            accessibilityRole="button" accessibilityLabel={canRequestPermission ? 'Allow the camera' : 'Open the phone settings'}
            onPress={() => (canRequestPermission ? requestPermission() : Linking.openSettings())}
            style={[styles.allow, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.allowText, { color: colors.accentText }]}>{canRequestPermission ? 'Allow the camera' : 'Open settings'}</Text>
          </Pressable>
        )}
        {device === undefined && hasPermission && (
          <Pressable accessibilityRole="button" accessibilityLabel="Choose a photo of a card" onPress={choosePhoto} style={[styles.allow, { backgroundColor: colors.accent }]}>
            <Text style={[styles.allowText, { color: colors.accentText }]}>Choose a photo</Text>
          </Pressable>
        )}
      </View>
    );
  }

  /* ----- switching lens ----- */

  // The switch is over. "failed" is null when the new lens works; otherwise it is the reason it didn't, and the camera goes
  // back to the lens it was using before (with a short message), so a lens that can't be used never leaves a dead camera.
  function endSwitch(failed: string | null) {
    if (!pendingRef.current) return;
    pendingRef.current = null;
    setPendingLens(null);
    if (failed === null) {
      mark('lens switch ok');
      setHint('');
      return;
    }
    mark(`lens switch failed: ${failed}`);
    setLensId(lensBefore.current);
    setHint('That lens could not be used, so the camera went back to the one before.');
  }

  // Set the camera's zoom level (the phone swaps lens by itself as the level changes). Anything that goes wrong only shows
  // a short message: the camera carries on as it was.
  function applyZoom(zoom: number) {
    try {
      const controller = cameraRef.current?.controller;
      if (!controller) return;
      mark(`zoom to ${zoom}`);
      controller.setZoom(zoom).catch((err: Error) => {
        mark(`zoom failed: ${err.message}`);
        setHint('The camera could not change to that zoom level.');
      });
    } catch (err) {
      mark(`zoom failed: ${(err as Error).message}`);
    }
  }

  // A lens button was tapped. A button on the camera already in use only changes the zoom level (it can be tapped again
  // after pinching, to go back to its level). A button for a different camera: Auto scan and the torch are switched off
  // first (the new camera may have no torch, and nothing should be taking photos while the camera is being set up again),
  // then the Camera below is rebuilt for it (see its "key").
  function chooseLens(lens: LensChoice) {
    if (pendingRef.current) return;
    if (lens.deviceId === device?.id) {
      setLensId(lens.id);
      setHint('');
      applyZoom(lens.zoom);
      return;
    }
    try {
      mark(`lens switch to ${lens.label}`);
      lensBefore.current = lensId;
      pendingRef.current = lens.id;
      setPendingLens(lens.id);
      setAuto(false);
      setTorchOn(false);
      setHint(`Switching to the ${lens.label.toLowerCase()} lens…`);
      setLensId(lens.id);
    } catch (err) {
      endSwitch((err as Error).message);
    }
  }

  /* ----- the camera ----- */

  const blocked = busy || !!paused || auto;
  return (
    <View style={styles.area} onLayout={onLayout}>
      {/* The live picture. Pinch to zoom, tap to focus. "cover" fills the area, cutting off the edges.
          "key" makes a brand-new camera session for each lens (switching lens on the same session crashed the app on a
          phone), and the torch is only asked for on a lens that has one (the ultra-wide usually hasn't). */}
      <Camera
        ref={cameraRef}
        key={device.id}
        style={StyleSheet.absoluteFill}
        device={device}
        isActive={focused && appActive}
        outputs={outputs}
        resizeMode="cover"
        torchMode={torchOn && device.hasTorch ? 'on' : 'off'}
        enableNativeZoomGesture
        enableNativeTapToFocusGesture
        onConfigured={() => mark('camera set up')}
        onPreviewStarted={() => mark('camera preview showing')}
        onStarted={() => {
          markCameraRunning();
          endSwitch(null);
          // A camera that has just started is at 1x: put back the zoom level of the lit button if it is a different one.
          // (A moment later, so the camera's controls are in place.)
          if (wantedZoom.current !== 1) setTimeout(() => applyZoom(wantedZoom.current), 150);
        }}
        onError={(error) => {
          mark(`camera error: ${error.message}`);
          // A flash (torch) error is not a camera failure: the camera itself is fine. Switch the flash off, say so in a
          // few words, and change nothing else (no retry with other settings, no lens change).
          if (/torch/i.test(error.message)) {
            setTorchOn(false);
            setHint('The flash could not be turned on.');
            return;
          }
          // An error while switching lens: go back to the lens before (and nothing else is tried)
          if (pendingRef.current) { endSwitch(error.message); return; }
          // The first error with the chosen photo settings: remake the photo taker with plain defaults and try again once
          if (!plainPhoto && !framesNow.current.output) { setPlainPhoto(true); setHint('The camera is trying again with simpler photo settings.'); return; }
          // If the live-frame output is on the camera, it may be the cause (some phones can't run it beside the photo taker):
          // drop it and carry on with photos only. Any later error is shown as usual.
          if (framesNow.current.output) {
            trust.current = { ...trust.current, off: true };
            framesNow.current.giveUp();
            return;
          }
          // Only the first line, kept short: the full text (with its long list of code lines) is in the crash trail
          setHint(error.message.split('\n')[0].slice(0, 120));
        }}
      />

      {/* Track card: an outline round the card being followed (white while it settles, the accent colour when it is about to
          be scanned, faint once it has been scanned) */}
      {track && !auto && tracking.seen && area.w > 0 && (
        <TrackOutline quad={tracking.seen.quad} area={area} hold={tracking.seen.hold} armed={tracking.seen.armed} accent={colors.accent} />
      )}

      {/* The card-shaped guide, with its four corners (not in Track mode, where the card can be anywhere) */}
      {area.w > 0 && (!track || auto) && (
        <View pointerEvents="none" style={{ position: 'absolute', left: guide.x, top: guide.y, width: guide.w, height: guide.h }}>
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
        </View>
      )}

      {/* One line of words: what just happened, a hint, or how to start */}
      <Text style={[styles.hint, { color: '#ffffff' }]} pointerEvents="none">
        {busy ? 'Reading the card…' : message || hint || (auto
          ? (seeing ? 'Got it. Take the card away for the next one' : 'Slide a card into the corners')
          : track
            ? (tracking.seen ? (tracking.seen.armed ? 'Hold still…' : 'Show the next card') : 'Show the whole card on a plain surface')
            : 'Line the card up in the corners')}
      </Text>

      {/* The lens buttons: only on a phone with more than one lens on the back. They sit on the picture just
          above the hint so the change can be watched live. */}
      {lenses.length > 1 && (
        <View pointerEvents="box-none" style={styles.lensRow}>
          {lenses.map((lens) => {
            const lit = lens.id === litLens;
            return (
              <Pressable
                key={lens.id}
                accessibilityRole="button" accessibilityLabel={`${lens.label} lens`} accessibilityState={{ selected: lit }}
                onPress={() => chooseLens(lens)}
                style={[styles.lens, { backgroundColor: lit ? colors.accent : 'rgba(0,0,0,0.55)', borderColor: lit ? colors.accent : 'rgba(255,255,255,0.45)' }]}
              >
                <Text style={[styles.lensText, { color: lit ? colors.accentText : '#ffffff' }]}>{lens.label}</Text>
              </Pressable>
            );
          })}
        </View>
      )}

      {/* The button that switches Track card on and off. (There used to be an Auto scan button beside it. It is gone: the
          website only has Track card, and the phone matches it. "auto" below is never switched on any more.) */}
      <View pointerEvents="box-none" style={styles.topMiddle}>
        <Pressable
          accessibilityRole="switch" accessibilityLabel="Track card" accessibilityState={{ checked: track && !auto }}
          onPress={toggleTrack}
          style={[styles.autoButton, { backgroundColor: track && !auto ? colors.accent : 'rgba(0,0,0,0.45)', borderColor: track && !auto ? colors.accent : 'rgba(255,255,255,0.45)' }]}
        >
          <Ionicons name="locate-outline" size={18} color={track && !auto ? colors.accentText : '#ffffff'} />
          <Text style={[styles.autoText, { color: track && !auto ? colors.accentText : '#ffffff' }]}>Track card</Text>
        </Pressable>
      </View>

      {/* The photo and torch buttons, in the top corners */}
      <Pressable accessibilityRole="button" accessibilityLabel="Choose a photo of a card" onPress={choosePhoto} style={[styles.side, styles.topLeftButton]}>
        <Ionicons name="images-outline" size={22} color="#ffffff" />
      </Pressable>
      {device.hasTorch && (
        <Pressable
          accessibilityRole="button" accessibilityLabel={torchOn ? 'Torch off' : 'Torch on'}
          onPress={() => setTorchOn(!torchOn)}
          style={[styles.side, styles.topRightButton]}
        >
          <Ionicons name={torchOn ? 'flash' : 'flash-outline'} size={22} color={torchOn ? colors.accent : '#ffffff'} />
        </Pressable>
      )}

      {/* Along the bottom: what the screen gives (the mode choice), the round scan button, what the screen gives (the list) */}
      <View style={styles.bar}>
        <View style={styles.barSide}>{bar?.left}</View>
        <Pressable
          accessibilityRole="button" accessibilityLabel="Scan the card" accessibilityState={{ disabled: blocked }}
          disabled={blocked}
          onPress={takePicture}
          style={[styles.shutter, blocked && { opacity: 0.4 }]}
        >
          {busy ? <ActivityIndicator color={colors.accentText} /> : <View style={[styles.shutterInner, { backgroundColor: colors.accent }]} />}
        </Pressable>
        <View style={[styles.barSide, styles.barRight]}>{bar?.right}</View>
      </View>
    </View>
  );
}

// The look: the same as the website's camera, so the two match
const styles = StyleSheet.create({
  area: { flex: 1, minHeight: 320, backgroundColor: '#000', overflow: 'hidden' },
  noCamera: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 },
  noCameraText: { fontSize: FONT.body, textAlign: 'center' },
  allow: { paddingHorizontal: 20, height: 44, borderRadius: ROUND.large, alignItems: 'center', justifyContent: 'center' },
  allowText: { fontSize: FONT.body, fontWeight: '700' },
  corner: { position: 'absolute', width: 26, height: 26, borderColor: '#ffffff', borderWidth: 3 },
  topLeft: { top: -3, left: -3, borderRightWidth: 0, borderBottomWidth: 0, borderTopLeftRadius: ROUND.medium },
  topRight: { top: -3, right: -3, borderLeftWidth: 0, borderBottomWidth: 0, borderTopRightRadius: ROUND.medium },
  bottomLeft: { bottom: -3, left: -3, borderRightWidth: 0, borderTopWidth: 0, borderBottomLeftRadius: ROUND.medium },
  bottomRight: { bottom: -3, right: -3, borderLeftWidth: 0, borderTopWidth: 0, borderBottomRightRadius: ROUND.medium },
  hint: { position: 'absolute', left: 16, right: 16, bottom: 112, textAlign: 'center', fontSize: FONT.small, textShadowColor: '#000', textShadowRadius: 4 },
  bar: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 100, flexDirection: 'row', alignItems: 'center', paddingBottom: 6 },
  side: { width: 44, height: 44, borderRadius: ROUND.large, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.45)' },
  topLeftButton: { position: 'absolute', top: 10, left: 12 },
  topRightButton: { position: 'absolute', top: 10, right: 12 },
  // The Track card button sits in the middle of the top edge, between the photo and torch buttons
  topMiddle: { position: 'absolute', top: 10, left: 60, right: 60, height: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  autoButton: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, height: 36, borderRadius: ROUND.large, borderWidth: 1.5 },
  autoText: { fontSize: FONT.small, fontWeight: '700' },
  // The row of lens buttons, centred just above the hint line
  lensRow: { position: 'absolute', left: 16, right: 16, bottom: 136, flexDirection: 'row', justifyContent: 'center', gap: 8 },
  lens: { paddingHorizontal: 12, height: 30, borderRadius: ROUND.large, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  lensText: { fontSize: FONT.caption, fontWeight: '700' },
  barSide: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12 },
  barRight: { justifyContent: 'flex-end' },
  shutter: { width: 64, height: 64, borderRadius: 32, borderWidth: 4, borderColor: '#ffffff', alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 48, height: 48, borderRadius: ROUND.large },
});
