import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import type { BrowserMultiFormatOneDReader } from '@zxing/browser';
import {
  Camera,
  CameraOff,
  Check,
  Database,
  FileSpreadsheet,
  FileText,
  ImageUp,
  Keyboard,
  Lock,
  Minus,
  Plus,
  RefreshCw,
  Save,
  ScanBarcode,
  Trash2,
  Wifi,
  WifiOff,
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { apiFetch } from '../../lib/api.ts';
import {
  getLocalInspectionSheets,
  saveInspectionSheetLocally,
  syncPendingAttendances,
  useNetworkSync,
} from '../../lib/attendanceSync.ts';
import {
  createIndustrialBarcodeReader,
  decodeCameraFrame,
  decodeLabelPhoto,
} from '../../lib/barcodeDecoder.ts';
import { exportRowsToExcel } from '../../lib/exportUtils.ts';
import {
  applyParsedBarcodeToDraft,
  createEmptyDraft,
  lookupProductDesignation,
  parseGaliaBarcode,
  type GaliaDraftBuffer,
  type ScanTargetMode,
} from '../../lib/galiaParser.ts';
import { idbGetCache, idbSetCache } from '../../lib/offlineDb.ts';
import { useAuth } from '../../context/AuthContext.tsx';
import { useFactoryFilter } from '../../context/FactoryFilterContext.tsx';
import { useToast } from '../../context/ToastContext.tsx';
import { BrandLogo } from '../../components/ui/BrandLogo.tsx';
import { InstallScanAppButton } from '../../components/ui/InstallScanAppButton.tsx';
import type {
  Employee,
  Factory,
  InspectionRow,
  InspectionSheet,
  InspectionShift,
} from '../../shared/types.ts';

const PRODUCT_CATALOG_CACHE_KEY = 'custom_galia_products';
const INSPECTIONS_CACHE_KEY = 'server_inspections_cache';
const EMPLOYEES_CACHE_KEY = 'inspection_employees_cache';

const DEFAULT_TODAY = '2026-12-10';

function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1040, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.12);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.13);
  } catch {
    // Ignore audio errors
  }
}

function createEmptySheet(params: {
  userId: string;
  userName: string;
  factoryId: string;
  clientMission: string;
  shift?: InspectionShift;
}): InspectionSheet {
  const now = new Date().toISOString();
  return {
    id: `insp-${Date.now()}`,
    documentCode: 'FOR-INS-004',
    date: DEFAULT_TODAY,
    shift: params.shift || 'M',
    factoryId: params.factoryId,
    clientMission: params.clientMission,
    productReference: '',
    rows: [],
    createdByUserId: params.userId,
    createdByName: params.userName,
    status: 'draft',
    syncedAt: null,
    createdAt: now,
    updatedAt: now,
  };
}

function exportForIns004Pdf(sheet: InspectionSheet): void {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

  // Top Header matching physical FOR-INS-004 form
  doc.setFillColor(24, 32, 42);
  doc.rect(10, 10, 277, 10, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(12);
  doc.text('AUTOBARRIER  -  FICHE DE TRACABILITE MISSION', 148.5, 16.5, { align: 'center' });

  doc.setTextColor(30, 41, 59);
  doc.setFontSize(9);
  doc.text(
    'Document : FOR-INS-004 - Suivi journalier des operations de tri / controle',
    148.5,
    24.5,
    { align: 'center' },
  );

  // Sheet metadata table matching Image 3
  const shiftFlags = `${sheet.shift === 'M' ? '[X]' : '[ ]'} M  /  ${sheet.shift === 'AM' ? '[X]' : '[ ]'} AM  /  ${sheet.shift === 'N' ? '[X]' : '[ ]'} N`;
  autoTable(doc, {
    startY: 27,
    head: [['DATE', 'SHIFT', 'CLIENT / MISSION', 'PRODUIT / REFERENCE']],
    body: [[sheet.date, shiftFlags, sheet.clientMission || '-', sheet.productReference || '-']],
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 8.5, halign: 'center' },
    bodyStyles: { fontSize: 9, textColor: [15, 23, 42], halign: 'center' },
    margin: { left: 10, right: 10 },
  });

  const metaBottom =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 45;

  const bodyRows: Array<Array<string | number>> = sheet.rows.map((r, i) => [
    i + 1,
    r.inspectorMatricule ? `${r.inspectorName} (${r.inspectorMatricule})` : r.inspectorName,
    r.lotDate,
    r.traceabilityNumber,
    r.productDesignation || r.productRef,
    r.qtySorted,
    r.qtyOk,
    r.qtyNok,
    r.comments,
  ]);

  // Pad to minimum 14 rows for printable paper fidelity
  while (bodyRows.length < 14) {
    bodyRows.push([bodyRows.length + 1, '', '', '', '', '', '', '', '']);
  }

  autoTable(doc, {
    startY: metaBottom + 3,
    head: [
      [
        'N°',
        'NOM / MATRICULE INSPECTEUR',
        'DATE LOT',
        'N° TRACABILITE / SERIE',
        'DESIGNATION PRODUIT',
        'QTE TRIEE / CONTROLEE',
        'QTE OK',
        'QTE NOK',
        'COMMENTAIRES',
      ],
    ],
    body: bodyRows,
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59], textColor: 255, fontSize: 7.5, halign: 'center' },
    bodyStyles: { fontSize: 8, textColor: [15, 23, 42], minCellHeight: 7.5 },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' },
      1: { cellWidth: 42 },
      2: { cellWidth: 22, halign: 'center' },
      3: { cellWidth: 34 },
      4: { cellWidth: 52 },
      5: { cellWidth: 22, halign: 'right' },
      6: { cellWidth: 18, halign: 'right' },
      7: { cellWidth: 18, halign: 'right' },
      8: { cellWidth: 59 },
    },
    margin: { left: 10, right: 10 },
  });

  const pageHeight = doc.internal.pageSize.getHeight();
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  doc.text('AUTOBARRIER', 10, pageHeight - 8);
  doc.text('FOR-INS-004 - Document a diffusion restreinte', 287, pageHeight - 8, { align: 'right' });

  doc.save(`FOR-INS-004_${sheet.date}_${sheet.shift}.pdf`);
}

export function InspectionScannerPage({
  embedded = false,
  privateMode = false,
}: {
  embedded?: boolean;
  privateMode?: boolean;
}) {
  const { user } = useAuth();
  const { factories: contextFactories, selectedFactoryId, shiftId } = useFactoryFilter();
  const { showToast } = useToast();
  const syncState = useNetworkSync();

  const [factories, setFactories] = useState<Factory[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [sheets, setSheets] = useState<InspectionSheet[]>([]);
  const [activeSheetId, setActiveSheetId] = useState<string>('');
  const [customCatalog, setCustomCatalog] = useState<Record<string, string>>({});

  // Scanner state
  const [scanTarget, setScanTarget] = useState<ScanTargetMode>('auto');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>('');
  const [manualInput, setManualInput] = useState('');
  const [lastScannedFeedback, setLastScannedFeedback] = useState<string | null>(null);
  const [inspectorName, setInspectorName] = useState(user?.name || '');
  const [inspectorMatricule, setInspectorMatricule] = useState('');
  const [draft, setDraft] = useState<GaliaDraftBuffer>(() => createEmptyDraft(DEFAULT_TODAY));
  const [draftOk, setDraftOk] = useState<number>(0);
  const [draftNok, setDraftNok] = useState<number>(0);
  const [draftComments, setDraftComments] = useState('');
  const [saving, setSaving] = useState(false);
  const [mobileTab, setMobileTab] = useState<'scan' | 'sheet'>('scan');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const readerRef = useRef<BrowserMultiFormatOneDReader | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const animTimerRef = useRef<number | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const scannerInputRef = useRef<HTMLInputElement | null>(null);

  const defaultShiftForFilter: InspectionShift =
    shiftId === 'shift-apres-midi' ? 'AM' : shiftId === 'shift-nuit' ? 'N' : 'M';

  // Load custom catalog + employees + factories + sheets (IndexedDB first, then API sync)
  const loadWorkspace = useCallback(async () => {
    const [storedCatalog, localSheets, cachedServerSheets, cachedEmployees, cachedFactories] =
      await Promise.all([
        idbGetCache<Record<string, string>>(PRODUCT_CATALOG_CACHE_KEY),
        getLocalInspectionSheets(),
        idbGetCache<InspectionSheet[]>(INSPECTIONS_CACHE_KEY),
        idbGetCache<Employee[]>(EMPLOYEES_CACHE_KEY),
        idbGetCache<Factory[]>('meta_factories_only'),
      ]);

    if (storedCatalog) setCustomCatalog(storedCatalog);
    if (cachedEmployees) setEmployees(cachedEmployees);
    if (cachedFactories && cachedFactories.length > 0) setFactories(cachedFactories);

    const mergeSheets = (localList: InspectionSheet[], serverList: InspectionSheet[]) => {
      const map = new Map<string, InspectionSheet>();
      for (const s of serverList) map.set(s.id, s);
      // Local unsynced edits win over server copies
      for (const s of localList) {
        const prev = map.get(s.id);
        if (!prev || s.updatedAt >= prev.updatedAt || !s.syncedAt) {
          map.set(s.id, s);
        }
      }
      return Array.from(map.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    };

    const initialMerged = mergeSheets(localSheets, cachedServerSheets || []);
    if (initialMerged.length > 0) {
      setSheets(initialMerged);
      setActiveSheetId((prev) => prev || initialMerged[0].id);
    }

    if (navigator.onLine) {
      try {
        const [inspRes, empRes, metaRes] = await Promise.all([
          apiFetch<{ data: InspectionSheet[] }>('/inspections'),
          apiFetch<{ data: Employee[] }>('/employees').catch(() => ({ data: [] as Employee[] })),
          contextFactories.length > 0
            ? Promise.resolve({ factories: contextFactories })
            : apiFetch<{ factories: Factory[] }>('/meta').catch(() => ({ factories: [] as Factory[] })),
        ]);

        void idbSetCache(INSPECTIONS_CACHE_KEY, inspRes.data);
        if (empRes.data.length > 0) {
          setEmployees(empRes.data);
          void idbSetCache(EMPLOYEES_CACHE_KEY, empRes.data);
        }
        if (metaRes.factories.length > 0) {
          setFactories(metaRes.factories);
          void idbSetCache('meta_factories_only', metaRes.factories);
        }

        const freshLocal = await getLocalInspectionSheets();
        const combined = mergeSheets(freshLocal, inspRes.data);
        if (combined.length > 0) {
          setSheets(combined);
          setActiveSheetId((prev) => (prev && combined.some((s) => s.id === prev) ? prev : combined[0].id));
          return;
        }
      } catch {
        // Stay gracefully on IndexedDB data
      }
    }

    if (initialMerged.length === 0) {
      const fallbackFactory = contextFactories[0] || factories[0];
      const fresh = createEmptySheet({
        userId: user?.id || 'offline-user',
        userName: user?.name || 'Inspecteur Terrain',
        factoryId: fallbackFactory?.id || '',
        clientMission: fallbackFactory?.name || 'Mission Contrôle Qualité',
        shift: defaultShiftForFilter,
      });
      await saveInspectionSheetLocally(fresh, false);
      setSheets([fresh]);
      setActiveSheetId(fresh.id);
    }
  }, [contextFactories, defaultShiftForFilter, user]);

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  // Default inspector matricule from logged-in employee profile if available
  useEffect(() => {
    if (!user) return;
    if (!inspectorName) setInspectorName(user.name);
    if (user.employeeId && employees.length > 0) {
      const me = employees.find((e) => e.id === user.employeeId);
      if (me) {
        setInspectorName(`${me.firstName} ${me.lastName}`);
        setInspectorMatricule(me.matricule);
      }
    }
  }, [user, employees]);

  useEffect(() => {
    const onSynced = () => {
      void loadWorkspace();
    };
    window.addEventListener('ab:inspections-synced', onSynced);
    window.addEventListener('ab:attendance-synced', onSynced);
    return () => {
      window.removeEventListener('ab:inspections-synced', onSynced);
      window.removeEventListener('ab:attendance-synced', onSynced);
    };
  }, [loadWorkspace]);

  const visibleSheets = useMemo(() => {
    if (!selectedFactoryId || selectedFactoryId === 'all') return sheets;
    const filtered = sheets.filter((s) => !s.factoryId || s.factoryId === selectedFactoryId);
    return filtered.length > 0 ? filtered : sheets;
  }, [sheets, selectedFactoryId]);

  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) || visibleSheets[0] || null,
    [sheets, visibleSheets, activeSheetId],
  );

  const persistSheetUpdate = useCallback(
    async (updated: InspectionSheet, triggerRemoteSync: boolean) => {
      const stamped: InspectionSheet = {
        ...updated,
        updatedAt: new Date().toISOString(),
        syncedAt: triggerRemoteSync && navigator.onLine && syncState.online ? updated.syncedAt : null,
      };
      setSheets((prev) => {
        const exists = prev.some((s) => s.id === stamped.id);
        return exists
          ? prev.map((s) => (s.id === stamped.id ? stamped : s))
          : [stamped, ...prev];
      });

      // Remember product designation in local IndexedDB catalog for offline lookup
      if (stamped.productReference) {
        const firstWord = stamped.productReference.split(/\s+/)[0]?.toUpperCase();
        if (firstWord && stamped.productReference.length > firstWord.length + 2) {
          const nextCat = { ...customCatalog, [firstWord]: stamped.productReference };
          setCustomCatalog(nextCat);
          void idbSetCache(PRODUCT_CATALOG_CACHE_KEY, nextCat);
        }
      }

      if (!triggerRemoteSync) {
        await saveInspectionSheetLocally(stamped, true);
        return;
      }

      if (!navigator.onLine || !syncState.online) {
        await saveInspectionSheetLocally(stamped, true);
        showToast(
          `Hors ligne (${syncState.storageEngine}) : fiche FOR-INS-004 sauvegardée localement. Synchronisation automatique dès reconnexion.`,
          'info',
        );
        return;
      }

      setSaving(true);
      try {
        const res = await apiFetch<{ data: InspectionSheet }>('/inspections', {
          method: 'POST',
          body: JSON.stringify(stamped),
        });
        const remoteSaved = res.data;
        await saveInspectionSheetLocally(remoteSaved, false);
        setSheets((prev) => prev.map((s) => (s.id === remoteSaved.id ? remoteSaved : s)));
        showToast('Fiche FOR-INS-004 synchronisée et enregistrée.');
      } catch {
        await saveInspectionSheetLocally(stamped, true);
        showToast(
          `Réseau indisponible : fiche conservée dans ${syncState.storageEngine} pour synchronisation automatique.`,
          'info',
        );
      } finally {
        setSaving(false);
      }
    },
    [customCatalog, showToast, syncState.online, syncState.storageEngine],
  );

  const handleCreateNewSheet = async () => {
    const factory =
      (selectedFactoryId !== 'all' && factories.find((f) => f.id === selectedFactoryId)) ||
      factories[0];
    const next = createEmptySheet({
      userId: user?.id || 'offline-user',
      userName: user?.name || 'Inspecteur Terrain',
      factoryId: factory?.id || '',
      clientMission: factory?.name || 'Mission Contrôle Qualité',
      shift: defaultShiftForFilter,
    });
    await saveInspectionSheetLocally(next, true);
    setSheets((prev) => [next, ...prev]);
    setActiveSheetId(next.id);
    setDraft(createEmptyDraft(next.date));
    setDraftOk(0);
    setDraftNok(0);
    setDraftComments('');
    showToast('Nouvelle fiche FOR-INS-004 créée localement.', 'info');
  };

  // Stop live camera cleanly
  const stopCamera = useCallback(() => {
    if (animTimerRef.current !== null) {
      window.clearTimeout(animTimerRef.current);
      animTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const getReader = () => {
    if (readerRef.current) return readerRef.current;
    const reader = createIndustrialBarcodeReader();
    readerRef.current = reader;
    return reader;
  };

  const processScannedCode = useCallback(
    (rawCode: string, explicitMode?: ScanTargetMode) => {
      const trimmed = rawCode.trim();
      if (!trimmed) return;

      const parsed = parseGaliaBarcode(trimmed, explicitMode ?? scanTarget, customCatalog);
      playScanBeep();
      setLastScannedFeedback(`${parsed.label} : ${parsed.cleanValue}`);

      setDraft((prev) => {
        const updated = applyParsedBarcodeToDraft(
          prev,
          parsed,
          activeSheet?.productReference || undefined,
        );
        if (parsed.detectedField === 'qty') {
          setDraftOk(updated.qtyTotal);
          setDraftNok(0);
        }
        return updated;
      });

      if (parsed.detectedField === 'product' && activeSheet) {
        const designation =
          parsed.designationHint ||
          lookupProductDesignation(parsed.cleanValue, customCatalog) ||
          parsed.cleanValue;
        if (activeSheet.productReference !== designation) {
          void persistSheetUpdate({ ...activeSheet, productReference: designation }, false);
        }
      }
    },
    [activeSheet, customCatalog, persistSheetUpdate, scanTarget],
  );

  // Camera scanning loop via canvas snapshot + ZXing (100% offline, works across browsers)
  const startCamera = async (overrideDeviceId?: string) => {
    setCameraError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError(
        'Caméra indisponible dans ce navigateur. Utilisez l’import photo d’étiquette ou la douchette USB.',
      );
      return;
    }

    stopCamera();

    try {
      const targetDeviceId = overrideDeviceId || selectedDeviceId;
      const stream = await navigator.mediaDevices.getUserMedia({
        video: targetDeviceId
          ? { deviceId: { exact: targetDeviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
          : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });

      streamRef.current = stream;
      setCameraActive(true);

      const allDevices = await navigator.mediaDevices.enumerateDevices().catch(() => []);
      const videoInputs = allDevices.filter((d) => d.kind === 'videoinput');
      setDevices(videoInputs);

      window.setTimeout(() => {
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        void video.play().catch(() => null);

        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        const reader = getReader();
        let frameBusy = false;

        const tick = async () => {
          if (!streamRef.current || !videoRef.current) return;
          if (!frameBusy && video.readyState >= 2 && video.videoWidth > 0 && ctx) {
            frameBusy = true;
            try {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              const text = await decodeCameraFrame(canvas, reader);
              const now = Date.now();
              if (
                text &&
                (text !== lastScanRef.current.code || now - lastScanRef.current.at > 1800)
              ) {
                lastScanRef.current = { code: text, at: now };
                processScannedCode(text);
              }
            } finally {
              frameBusy = false;
            }
          }
          if (streamRef.current && videoRef.current) {
            animTimerRef.current = window.setTimeout(() => {
              void tick();
            }, 220);
          }
        };

        animTimerRef.current = window.setTimeout(() => {
          void tick();
        }, 320);
      }, 60);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Permission caméra refusée.';
      setCameraError(
        `Impossible d’activer la caméra (${msg}). Utilisez le bouton Photo d’étiquette ou la douchette USB ci-dessous.`,
      );
      setCameraActive(false);
    }
  };

  // Decode barcode(s) from uploaded or captured GALIA label photo (native detector + isolated 1D crop regions)
  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';

    const reader = getReader();
    const imgUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Image illisible'));
        img.src = imgUrl;
      });

      const foundCodes = await decodeLabelPhoto(img, reader);

      if (foundCodes.length === 0) {
        showToast(
          'Aucun code-barres 1D net détecté sur cette photo. Rapprochez la caméra d’un seul code-barres ou saisissez le code manuellement.',
          'info',
        );
      } else {
        for (const code of foundCodes) {
          processScannedCode(code, 'auto');
        }
        showToast(`${foundCodes.length} code(s)-barres extrait(s) de l’étiquette.`);
      }
    } catch {
      showToast('Impossible de lire le fichier image.', 'error');
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    // Support scanning/pasting multiple codes separated by space/comma/newline
    const tokens = manualInput
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    for (const token of tokens) {
      processScannedCode(token);
    }
    setManualInput('');
    scannerInputRef.current?.focus();
  };

  const handleAddDraftRowToSheet = async () => {
    if (!activeSheet) return;
    if (!draft.traceabilityNumber.trim() && !draft.productRef.trim() && !draft.productDesignation.trim()) {
      showToast('Scannez au moins un N° de traçabilité / lot ou une référence produit.', 'error');
      return;
    }

    const sortedCount = Math.max(0, draft.qtyTotal || draftOk + draftNok);
    const okCount = draftOk || (draftNok === 0 ? sortedCount : Math.max(0, sortedCount - draftNok));
    const nokCount = draftNok;

    const autoComments: string[] = [];
    if (draft.supplierRef) autoComments.push(`Fournisseur 30S: ${draft.supplierRef}`);
    if (draft.confirmationNumber) autoComments.push(`Conf: ${draft.confirmationNumber}`);
    if (draft.manufacturingOrder) autoComments.push(`OF: ${draft.manufacturingOrder}`);
    if (draftComments.trim()) autoComments.push(draftComments.trim());

    const nextRow: InspectionRow = {
      id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lineNumber: activeSheet.rows.length + 1,
      inspectorName: inspectorName.trim() || user?.name || 'Inspecteur',
      inspectorMatricule: inspectorMatricule.trim(),
      lotDate: draft.lotDate || activeSheet.date,
      traceabilityNumber: draft.traceabilityNumber.trim(),
      productRef: draft.productRef.trim(),
      productDesignation:
        draft.productDesignation.trim() ||
        draft.productRef.trim() ||
        activeSheet.productReference,
      supplierRef: draft.supplierRef || undefined,
      confirmationNumber: draft.confirmationNumber || undefined,
      manufacturingOrder: draft.manufacturingOrder || undefined,
      qtySorted: sortedCount || okCount + nokCount,
      qtyOk: okCount,
      qtyNok: nokCount,
      comments: autoComments.join(' · '),
      scannedBarcodes: draft.scannedBarcodes,
      scannedAt: new Date().toISOString(),
    };

    let nextCatalog = customCatalog;
    if (
      nextRow.productRef &&
      nextRow.productDesignation &&
      nextRow.productDesignation.toUpperCase() !== nextRow.productRef.toUpperCase()
    ) {
      nextCatalog = {
        ...customCatalog,
        [nextRow.productRef.toUpperCase()]: nextRow.productDesignation,
      };
      setCustomCatalog(nextCatalog);
      void idbSetCache(PRODUCT_CATALOG_CACHE_KEY, nextCatalog);
    }

    const resolvedHeaderRef = nextRow.productDesignation || nextRow.productRef;
    const nextSheet: InspectionSheet = {
      ...activeSheet,
      productReference: resolvedHeaderRef || activeSheet.productReference,
      rows: [...activeSheet.rows, nextRow],
    };

    await persistSheetUpdate(nextSheet, false);
    setDraft(createEmptyDraft(activeSheet.date, draft.productRef, nextCatalog));
    setDraftOk(0);
    setDraftNok(0);
    setDraftComments('');
    showToast(`Ligne N° ${nextRow.lineNumber} enregistrée dans ${syncState.storageEngine}.`);
  };

  const handleUpdateSheetRow = (rowId: string, patch: Partial<InspectionRow>) => {
    if (!activeSheet) return;
    const nextRows = activeSheet.rows.map((r) => {
      if (r.id !== rowId) return r;
      const merged = { ...r, ...patch };
      if (patch.qtyOk !== undefined || patch.qtyNok !== undefined) {
        const sum = Math.max(0, Number(merged.qtyOk || 0)) + Math.max(0, Number(merged.qtyNok || 0));
        if (patch.qtySorted === undefined && (merged.qtySorted === 0 || sum > merged.qtySorted)) {
          merged.qtySorted = sum;
        }
      }
      return merged;
    });
    void persistSheetUpdate({ ...activeSheet, rows: nextRows }, false);
  };

  const handleDeleteRow = (rowId: string) => {
    if (!activeSheet) return;
    const remaining = activeSheet.rows
      .filter((r) => r.id !== rowId)
      .map((r, i) => ({ ...r, lineNumber: i + 1 }));
    void persistSheetUpdate({ ...activeSheet, rows: remaining }, false);
  };

  const handleAddBlankRow = () => {
    if (!activeSheet) return;
    const blank: InspectionRow = {
      id: `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      lineNumber: activeSheet.rows.length + 1,
      inspectorName: inspectorName.trim() || user?.name || '',
      inspectorMatricule: inspectorMatricule.trim(),
      lotDate: activeSheet.date,
      traceabilityNumber: '',
      productRef: activeSheet.productReference.split(/\s+/)[0] || '',
      productDesignation: activeSheet.productReference || '',
      qtySorted: 0,
      qtyOk: 0,
      qtyNok: 0,
      comments: '',
      scannedAt: new Date().toISOString(),
    };
    void persistSheetUpdate({ ...activeSheet, rows: [...activeSheet.rows, blank] }, false);
  };

  const totals = useMemo(() => {
    if (!activeSheet) return { sorted: 0, ok: 0, nok: 0, rate: 100 };
    const sorted = activeSheet.rows.reduce((s, r) => s + Number(r.qtySorted || 0), 0);
    const ok = activeSheet.rows.reduce((s, r) => s + Number(r.qtyOk || 0), 0);
    const nok = activeSheet.rows.reduce((s, r) => s + Number(r.qtyNok || 0), 0);
    const denom = ok + nok > 0 ? ok + nok : sorted;
    const rate = denom > 0 ? Math.round((ok / denom) * 1000) / 10 : 100;
    return { sorted, ok, nok, rate };
  }, [activeSheet]);

  const handleExportExcel = () => {
    if (!activeSheet) return;
    exportRowsToExcel(
      `FOR-INS-004_${activeSheet.date}_${activeSheet.shift}`,
      'FOR-INS-004',
      activeSheet.rows.map((r, idx) => ({
        'N°': idx + 1,
        'NOM / MATRICULE INSPECTEUR': r.inspectorMatricule
          ? `${r.inspectorName} (${r.inspectorMatricule})`
          : r.inspectorName,
        'DATE LOT': r.lotDate,
        'N° TRAÇABILITÉ / SÉRIE': r.traceabilityNumber,
        'DÉSIGNATION PRODUIT': r.productDesignation || r.productRef,
        'QTÉ TRIÉE / CONTRÔLÉE': r.qtySorted,
        'QTÉ OK': r.qtyOk,
        'QTÉ NOK': r.qtyNok,
        COMMENTAIRES: r.comments,
      })),
    );
  };

  const draftDenom =
    draftOk + draftNok > 0 ? draftOk + draftNok : Math.max(0, draft.qtyTotal);
  const draftConformityRate =
    draftDenom > 0 ? Math.round((draftOk / draftDenom) * 1000) / 10 : 100;

  return (
    <div className="space-y-5">
      {/* Étape 1 : Barre de Commande & Contexte Mission FOR-INS-004 */}
      <div className="bg-[#0B111A] text-white rounded-lg border border-zinc-800 px-4 sm:px-5 py-4 flex flex-wrap items-center justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <span className="text-[10px] font-mono uppercase tracking-widest text-orange-400">
              Contrôle Qualité Terrain · FOR-INS-004
            </span>
            {!privateMode && (
              <span className="text-[11px] font-mono text-zinc-400">
                ·{' '}
                <span className={syncState.online ? 'text-emerald-400' : 'text-amber-400'}>
                  {syncState.online ? 'En ligne' : 'Hors ligne'}
                </span>{' '}
                · {syncState.storageEngine}
              </span>
            )}
          </div>
          <h1 className="font-display text-lg sm:text-2xl font-bold tracking-tight text-white mt-0.5">
            Poste de Scan GALIA & Fiche Traçabilité
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Capture optique ou douchette hors ligne d’étiquettes GALIA / Odette avec ID client variable et enregistrement direct sur fiche FOR-INS-004.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {!privateMode && (
            <>
              <InstallScanAppButton
                variant="secondary"
                label="App Mobile"
                className="min-h-[40px]"
              />
              <Link
                to="/scan"
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-md border border-zinc-700 bg-[#111824] text-xs font-semibold text-zinc-100 hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <Lock className="w-3.5 h-3.5 text-orange-400" />
                <span>Poste privé</span>
              </Link>
            </>
          )}
          <select
            value={activeSheet?.id || ''}
            onChange={(e) => setActiveSheetId(e.target.value)}
            className="min-h-[40px] px-3 py-2 text-xs font-mono rounded-md border border-zinc-700 bg-[#111824] text-zinc-100 max-w-[240px] truncate focus:outline-none focus:border-orange-500"
            aria-label="Sélectionner une fiche FOR-INS-004"
          >
            {visibleSheets.map((s) => (
              <option key={s.id} value={s.id}>
                {s.date} · Shift {s.shift} · {s.rows.length} ligne(s)
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => void handleCreateNewSheet()}
            className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-md border border-zinc-700 bg-[#111824] text-zinc-100 text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Nouvelle fiche</span>
          </button>

          {activeSheet && (
            <>
              <button
                type="button"
                onClick={handleExportExcel}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-md border border-zinc-700 bg-[#111824] text-zinc-100 text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
                <span>Excel</span>
              </button>
              <button
                type="button"
                onClick={() => exportForIns004Pdf(activeSheet)}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3 py-2 rounded-md border border-zinc-700 bg-[#111824] text-zinc-100 text-xs font-semibold hover:bg-zinc-800 whitespace-nowrap shrink-0"
              >
                <FileText className="w-3.5 h-3.5 text-orange-400" />
                <span>PDF FOR-INS-004</span>
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  void persistSheetUpdate({ ...activeSheet, status: 'validated' }, true)
                }
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 rounded-md bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>
                  {saving
                    ? 'Enregistrement…'
                    : syncState.online
                      ? 'Valider & Synchroniser'
                      : 'Sauvegarder (IndexedDB)'}
                </span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Pending Offline Sync Banner */}
      {syncState.pendingInspections.length > 0 && (
        <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-300 dark:border-amber-900 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 shrink-0" />
            <span>
              <strong>{syncState.pendingInspections.length} fiche(s) FOR-INS-004</strong> stockée(s) dans {syncState.storageEngine} en attente de synchronisation serveur.
            </span>
          </div>
          <button
            type="button"
            disabled={syncState.syncing}
            onClick={() => void syncPendingAttendances()}
            className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-700 text-white font-semibold whitespace-nowrap"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncState.syncing ? 'animate-spin' : ''}`} />
            <span>Synchroniser maintenant</span>
          </button>
        </div>
      )}

      {/* Logical 3-Step Sequence Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-px bg-zinc-200 dark:bg-zinc-800 rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden text-xs">
        <div className="bg-white dark:bg-[#111824] px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono font-bold text-orange-600 dark:text-orange-400">01</span>
            <span className="font-semibold text-zinc-900 dark:text-white truncate">
              Acquisition Code-barres
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-500 whitespace-nowrap">
            {cameraActive ? 'Caméra active' : 'Prêt'}
          </span>
        </div>

        <div className="bg-white dark:bg-[#111824] px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono font-bold text-orange-600 dark:text-orange-400">02</span>
            <span className="font-semibold text-zinc-900 dark:text-white truncate">
              Étiquette GALIA & Tri OK/NOK
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-500 whitespace-nowrap truncate">
            {draft.productRef ? `ID ${draft.productRef}` : 'ID variable'}
          </span>
        </div>

        <div className="bg-white dark:bg-[#111824] px-4 py-2.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono font-bold text-orange-600 dark:text-orange-400">03</span>
            <span className="font-semibold text-zinc-900 dark:text-white truncate">
              Fiche FOR-INS-004
            </span>
          </div>
          <span className="font-mono text-[11px] text-zinc-500 tabular-nums whitespace-nowrap">
            {activeSheet?.rows.length || 0} ligne(s) · {totals.rate}% OK
          </span>
        </div>
      </div>

      {/* Mobile / Tablet Ergonomic Switcher (< lg) */}
      <div className="lg:hidden grid grid-cols-2 gap-1.5 p-1 bg-zinc-200/80 dark:bg-[#111824] border border-zinc-300 dark:border-zinc-800 rounded-lg">
        <button
          type="button"
          onClick={() => setMobileTab('scan')}
          className={`min-h-[44px] px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            mobileTab === 'scan'
              ? 'bg-orange-600 text-white'
              : 'text-zinc-700 dark:text-zinc-300'
          }`}
        >
          1. Poste Scan & Tri
        </button>
        <button
          type="button"
          onClick={() => setMobileTab('sheet')}
          className={`min-h-[44px] px-3 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap ${
            mobileTab === 'sheet'
              ? 'bg-orange-600 text-white'
              : 'text-zinc-700 dark:text-zinc-300'
          }`}
        >
          2. Fiche FOR-INS-004 ({activeSheet?.rows.length || 0})
        </button>
      </div>

      {/* Étape 2 : Console Dual Acquisition (Gauche) + Étiquette GALIA Reconstruite & Tri (Droite) */}
      <div
        className={`${
          mobileTab === 'scan' ? 'grid' : 'hidden lg:grid'
        } grid-cols-1 ${embedded ? 'lg:grid-cols-12' : 'xl:grid-cols-12'} gap-5`}
      >
        {/* Left Console: Capture Optique & Douchette */}
        <div
          className={`${
            embedded ? 'lg:col-span-5' : 'xl:col-span-5'
          } bg-white dark:bg-[#111824] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col`}
        >
          <div className="bg-zinc-900 dark:bg-[#0B111A] text-white px-4 py-3 border-b border-zinc-800 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <ScanBarcode className="w-4 h-4 text-orange-500 shrink-0" />
              <h2 className="font-display font-bold text-sm truncate">
                01 · Acquisition Optique & Douchette
              </h2>
            </div>
            <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400 whitespace-nowrap">
              1D GALIA / Odette
            </span>
          </div>

          <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col">
            {/* Primary Touch Capture Buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {cameraActive ? (
                <button
                  type="button"
                  onClick={stopCamera}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-md bg-red-600 hover:bg-red-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <CameraOff className="w-4 h-4 shrink-0" />
                  <span>Arrêter caméra</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold whitespace-nowrap"
                >
                  <Camera className="w-4 h-4 shrink-0" />
                  <span>Caméra Live</span>
                </button>
              )}

              <label className="min-h-[44px] inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-900 dark:text-zinc-100 text-xs font-semibold cursor-pointer whitespace-nowrap">
                <ImageUp className="w-4 h-4 text-orange-600 dark:text-orange-400 shrink-0" />
                <span>Photo Étiquette</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleImageUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Target Field Selector */}
            <div>
              <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 dark:text-zinc-400 mb-2">
                Champ cible du prochain scan
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'auto', label: 'Auto GALIA' },
                    { id: 'product', label: 'ID Client (P)' },
                    { id: 'traceability', label: 'N° Lot (H)' },
                    { id: 'qty', label: 'Quantité (Q)' },
                    { id: 'supplier', label: 'Fournisseur (30S)' },
                    { id: 'confirmation', label: 'Confirmation' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setScanTarget(m.id)}
                    className={`min-h-[38px] px-2.5 py-1.5 text-[11px] font-semibold rounded-md border transition-colors whitespace-nowrap ${
                      scanTarget === m.id
                        ? 'bg-zinc-900 dark:bg-orange-600 text-white border-zinc-900 dark:border-orange-600'
                        : 'border-zinc-200 dark:border-zinc-700 text-zinc-700 dark:text-zinc-300 hover:bg-zinc-50 dark:hover:bg-zinc-800'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Live Camera Viewfinder or Optical Ready Reticle */}
            {cameraActive ? (
              <div className="space-y-2">
                <div className="relative rounded-md overflow-hidden bg-[#070B10] border border-zinc-800 aspect-video flex items-center justify-center">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                  <div className="pointer-events-none absolute inset-6 border border-orange-500/80 rounded">
                    <div className="absolute inset-x-0 top-1/2 h-0.5 bg-orange-500" />
                  </div>
                </div>
                {devices.length > 1 && (
                  <select
                    value={selectedDeviceId}
                    onChange={(e) => {
                      setSelectedDeviceId(e.target.value);
                      void startCamera(e.target.value);
                    }}
                    className="w-full min-h-[40px] px-3 py-1.5 text-xs rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14]"
                  >
                    {devices.map((d, idx) => (
                      <option key={d.deviceId || idx} value={d.deviceId}>
                        {d.label || `Caméra ${idx + 1}`}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ) : (
              <div className="rounded-md bg-[#070B10] border border-dashed border-zinc-700 px-4 py-5 text-center space-y-1.5">
                <ScanBarcode className="w-6 h-6 text-zinc-500 mx-auto" />
                <div className="text-xs font-medium text-zinc-200">
                  Viseur optique prêt (Caméra ou Photo GALIA)
                </div>
                <p className="text-[11px] text-zinc-400">
                  Activez la caméra ou prenez une photo de l’étiquette : le lecteur extrait P, Q, H, 30S et N° confirmation hors ligne.
                </p>
              </div>
            )}

            {cameraError && (
              <div className="p-3 rounded-md bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900 text-xs text-amber-800 dark:text-amber-300">
                {cameraError}
              </div>
            )}

            {/* USB / Bluetooth Handheld Scanner or Manual Entry */}
            <form onSubmit={handleManualSubmit} className="space-y-2 mt-auto pt-2 border-t border-zinc-100 dark:border-zinc-800">
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-zinc-600 dark:text-zinc-300">
                <Keyboard className="w-3.5 h-3.5 text-zinc-400" />
                <span>Douchette USB / Bluetooth ou saisie code-barres</span>
              </label>
              <div className="flex gap-2">
                <input
                  ref={scannerInputRef}
                  type="text"
                  value={manualInput}
                  onChange={(e) => setManualInput(e.target.value)}
                  placeholder="Ex: P<ID client>, H<N° lot>, Q40, 30S<Fournisseur>…"
                  className="flex-1 min-h-[44px] px-3 py-2 text-xs font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] focus:outline-none focus:border-orange-500"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-4 py-2 rounded-md bg-zinc-900 dark:bg-orange-600 hover:opacity-90 text-white text-xs font-semibold whitespace-nowrap"
                >
                  Lire
                </button>
              </div>
            </form>

            {lastScannedFeedback && (
              <div className="px-3 py-2 rounded-md bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 text-xs text-emerald-800 dark:text-emerald-300 flex items-center gap-2 font-mono">
                <Check className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{lastScannedFeedback}</span>
              </div>
            )}
          </div>
        </div>

        {/* Right Console: Étiquette GALIA Reconstruite & Contrôle Tri Tactile */}
        <div
          className={`${
            embedded ? 'lg:col-span-7' : 'xl:col-span-7'
          } bg-white dark:bg-[#111824] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden flex flex-col`}
        >
          <div className="bg-zinc-900 dark:bg-[#0B111A] text-white px-4 py-3 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-sm">
                02 · Étiquette GALIA Reconstruite & Contrôle Tri OK / NOK
              </h2>
            </div>
            <button
              type="button"
              onClick={() => {
                setDraft(createEmptyDraft(activeSheet?.date || DEFAULT_TODAY));
                setDraftOk(0);
                setDraftNok(0);
                setDraftComments('');
              }}
              className="text-[11px] font-mono text-zinc-400 hover:text-white underline-offset-2 hover:underline"
            >
              Vider le tampon
            </button>
          </div>

          <div className="p-4 sm:p-5 space-y-4 flex-1 flex flex-col justify-between">
            <div className="space-y-4">
              {/* Sub-block A: Variable Client ID (P), Product Designation & Inspector */}
              <div className="p-3.5 rounded-md bg-zinc-50 dark:bg-[#090D14] border border-zinc-200 dark:border-zinc-800 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-orange-600 dark:text-orange-400 font-semibold">
                    A · Identification Produit Variable & Inspecteur
                  </span>
                  <span className="text-[10px] font-mono text-zinc-400">
                    Code (P) dynamique
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-xs">
                  <div className="sm:col-span-4">
                    <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                      ID Client / N° Produit (P)
                    </label>
                    <input
                      type="text"
                      value={draft.productRef}
                      onChange={(e) => {
                        const ref = e.target.value;
                        const hint = lookupProductDesignation(ref, customCatalog);
                        const prevRefUpper = draft.productRef.trim().toUpperCase();
                        const prevDesUpper = draft.productDesignation.trim().toUpperCase();
                        const belongedToPrevRef =
                          !prevDesUpper ||
                          (prevRefUpper.length > 0 && prevDesUpper.startsWith(prevRefUpper));
                        setDraft({
                          ...draft,
                          productRef: ref,
                          productDesignation:
                            hint || (belongedToPrevRef ? ref : draft.productDesignation),
                        });
                      }}
                      placeholder="ID client variable"
                      className="w-full min-h-[42px] px-2.5 py-2 font-mono font-bold rounded-md border border-orange-300 dark:border-orange-900/70 bg-white dark:bg-[#111824] focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div className="sm:col-span-8">
                    <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                      Désignation Produit
                    </label>
                    <input
                      type="text"
                      value={draft.productDesignation}
                      onChange={(e) => setDraft({ ...draft, productDesignation: e.target.value })}
                      placeholder="Désignation (auto selon scan P ou saisie libre)"
                      className="w-full min-h-[42px] px-2.5 py-2 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824] focus:outline-none focus:border-orange-500"
                    />
                  </div>

                  <div className="sm:col-span-12">
                    <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                      Inspecteur (Nom / Matricule)
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        list="inspection-employees-list"
                        value={inspectorName}
                        onChange={(e) => {
                          const val = e.target.value;
                          setInspectorName(val);
                          const hit = employees.find(
                            (emp) => `${emp.firstName} ${emp.lastName}` === val || emp.matricule === val,
                          );
                          if (hit) {
                            setInspectorName(`${hit.firstName} ${hit.lastName}`);
                            setInspectorMatricule(hit.matricule);
                          }
                        }}
                        placeholder="Nom inspecteur"
                        className="flex-1 min-h-[40px] px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824] focus:outline-none focus:border-orange-500"
                      />
                      <input
                        type="text"
                        value={inspectorMatricule}
                        onChange={(e) => setInspectorMatricule(e.target.value)}
                        placeholder="Mat."
                        className="w-28 min-h-[40px] px-2.5 py-1.5 font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824] focus:outline-none focus:border-orange-500"
                      />
                    </div>
                    <datalist id="inspection-employees-list">
                      {employees.map((emp) => (
                        <option key={emp.id} value={`${emp.firstName} ${emp.lastName}`}>
                          {emp.matricule}
                        </option>
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>

              {/* Sub-block B: Traçabilité Lot, Date, Fournisseur (30S), Confirmation / OF */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                    N° Lot / Série (H)
                  </label>
                  <input
                    type="text"
                    value={draft.traceabilityNumber}
                    onChange={(e) => setDraft({ ...draft, traceabilityNumber: e.target.value })}
                    placeholder="Ex: 52791507208"
                    className="w-full min-h-[40px] px-2.5 py-1.5 font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                    Date Lot
                  </label>
                  <input
                    type="date"
                    value={draft.lotDate}
                    onChange={(e) => setDraft({ ...draft, lotDate: e.target.value })}
                    className="w-full min-h-[40px] px-2.5 py-1.5 font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                    Fournisseur (30S)
                  </label>
                  <input
                    type="text"
                    value={draft.supplierRef}
                    onChange={(e) => setDraft({ ...draft, supplierRef: e.target.value })}
                    placeholder="Ex: 2949991"
                    className="w-full min-h-[40px] px-2.5 py-1.5 font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] focus:outline-none focus:border-orange-500"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                    Confirmation / OF
                  </label>
                  <input
                    type="text"
                    value={draft.confirmationNumber}
                    onChange={(e) => setDraft({ ...draft, confirmationNumber: e.target.value })}
                    placeholder="Ex: 11248290"
                    className="w-full min-h-[40px] px-2.5 py-1.5 font-mono rounded-md border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>

              {/* Sub-block C: Tactile Tri OK / NOK Stepper Controls */}
              <div className="p-3.5 rounded-md bg-zinc-50 dark:bg-[#090D14] border border-zinc-200 dark:border-zinc-800 space-y-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-500 font-semibold">
                    C · Comptage Contrôle Tri (Steppers Tactiles)
                  </span>
                  <span className="font-mono text-[11px] font-semibold text-zinc-700 dark:text-zinc-300 tabular-nums">
                    Conformité lot :{' '}
                    <span className={draftNok > 0 ? 'text-orange-600 dark:text-orange-400' : 'text-emerald-600 dark:text-emerald-400'}>
                      {draftConformityRate}%
                    </span>
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  {/* Qté Triée (Q) */}
                  <div>
                    <label className="block text-[11px] font-semibold text-zinc-600 dark:text-zinc-300 mb-1">
                      Qté Triée (Q)
                    </label>
                    <div className="flex items-stretch">
                      <button
                        type="button"
                        onClick={() => {
                          const total = Math.max(0, draft.qtyTotal - 1);
                          setDraft({ ...draft, qtyTotal: total });
                          setDraftOk(Math.max(0, total - draftNok));
                        }}
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-s-md border border-e-0 border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        aria-label="Diminuer quantité triée"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={draft.qtyTotal}
                        onChange={(e) => {
                          const total = Math.max(0, Number(e.target.value));
                          setDraft({ ...draft, qtyTotal: total });
                          setDraftOk(Math.max(0, total - draftNok));
                        }}
                        className="w-full min-h-[44px] px-2 text-center font-mono font-bold tabular-nums border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const total = draft.qtyTotal + 1;
                          setDraft({ ...draft, qtyTotal: total });
                          setDraftOk(Math.max(0, total - draftNok));
                        }}
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-e-md border border-s-0 border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824] hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        aria-label="Augmenter quantité triée"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Qté OK */}
                  <div>
                    <label className="block text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 mb-1">
                      Qté OK
                    </label>
                    <div className="flex items-stretch">
                      <button
                        type="button"
                        onClick={() => {
                          const okVal = Math.max(0, draftOk - 1);
                          setDraftOk(okVal);
                          setDraft((prev) => ({
                            ...prev,
                            qtyTotal: Math.max(prev.qtyTotal, okVal + draftNok),
                          }));
                        }}
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-s-md border border-e-0 border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                        aria-label="Diminuer quantité OK"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={draftOk}
                        onChange={(e) => {
                          const okVal = Math.max(0, Number(e.target.value));
                          setDraftOk(okVal);
                          setDraft((prev) => ({
                            ...prev,
                            qtyTotal: Math.max(prev.qtyTotal, okVal + draftNok),
                          }));
                        }}
                        className="w-full min-h-[44px] px-2 text-center font-mono font-bold tabular-nums text-emerald-700 dark:text-emerald-400 border border-emerald-300 dark:border-emerald-900 bg-emerald-50/40 dark:bg-emerald-950/20 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const okVal = draftOk + 1;
                          setDraftOk(okVal);
                          setDraft((prev) => ({
                            ...prev,
                            qtyTotal: Math.max(prev.qtyTotal, okVal + draftNok),
                          }));
                        }}
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-e-md border border-s-0 border-emerald-300 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
                        aria-label="Augmenter quantité OK"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Qté NOK */}
                  <div>
                    <label className="block text-[11px] font-semibold text-red-700 dark:text-red-400 mb-1">
                      Qté NOK
                    </label>
                    <div className="flex items-stretch">
                      <button
                        type="button"
                        onClick={() => {
                          const nokVal = Math.max(0, draftNok - 1);
                          setDraftNok(nokVal);
                          if (draft.qtyTotal >= nokVal) {
                            setDraftOk(draft.qtyTotal - nokVal);
                          }
                        }}
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-s-md border border-e-0 border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40"
                        aria-label="Diminuer quantité NOK"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>
                      <input
                        type="number"
                        min={0}
                        value={draftNok}
                        onChange={(e) => {
                          const nokVal = Math.max(0, Number(e.target.value));
                          setDraftNok(nokVal);
                          if (draft.qtyTotal >= nokVal) {
                            setDraftOk(draft.qtyTotal - nokVal);
                          } else {
                            setDraft((prev) => ({ ...prev, qtyTotal: draftOk + nokVal }));
                          }
                        }}
                        className="w-full min-h-[44px] px-2 text-center font-mono font-bold tabular-nums text-red-700 dark:text-red-400 border border-red-300 dark:border-red-900 bg-red-50/40 dark:bg-red-950/20 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nokVal = draftNok + 1;
                          setDraftNok(nokVal);
                          if (draft.qtyTotal >= nokVal) {
                            setDraftOk(draft.qtyTotal - nokVal);
                          } else {
                            setDraft((prev) => ({ ...prev, qtyTotal: draftOk + nokVal }));
                          }
                        }}
                        className="min-h-[44px] min-w-[40px] flex items-center justify-center rounded-e-md border border-s-0 border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-400 hover:bg-red-100 dark:hover:bg-red-900/40"
                        aria-label="Augmenter quantité NOK"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-zinc-500 mb-1">
                    Commentaires tri / défauts
                  </label>
                  <input
                    type="text"
                    value={draftComments}
                    onChange={(e) => setDraftComments(e.target.value)}
                    placeholder="RAS / Nature défaut…"
                    className="w-full min-h-[40px] px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824] focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-zinc-200 dark:border-zinc-800">
              <div className="text-[11px] text-zinc-500 font-mono truncate max-w-full sm:max-w-[55%]">
                {draft.scannedBarcodes.length > 0
                  ? `Codes lus : ${draft.scannedBarcodes.join(' · ')}`
                  : 'En attente de lecture code-barres…'}
              </div>
              <button
                type="button"
                onClick={() => void handleAddDraftRowToSheet()}
                className="w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-md bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold whitespace-nowrap"
              >
                <Plus className="w-4 h-4" />
                <span>Enregistrer la ligne sur FOR-INS-004</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Étape 3 : Fiche Officielle FOR-INS-004 (Format Traçabilité Mission) */}
      {activeSheet && (
        <div
          className={`${
            mobileTab === 'sheet' ? 'block' : 'hidden lg:block'
          } bg-white dark:bg-[#111824] rounded-lg border border-zinc-200 dark:border-zinc-800 overflow-hidden`}
        >
          {/* Document Header Banner */}
          <div className="bg-[#0B111A] text-white px-5 py-3.5 border-b border-zinc-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="bg-white rounded px-2 py-1">
                <BrandLogo className="h-6 w-auto" />
              </div>
              <div>
                <div className="font-display font-bold text-sm tracking-wide">
                  AUTOBARRIER — FICHE DE TRAÇABILITÉ MISSION
                </div>
                <div className="text-[11px] font-mono text-zinc-400">
                  Document : FOR-INS-004 · Suivi journalier des opérations de tri / contrôle
                </div>
              </div>
            </div>

            <div className="flex items-center gap-4 text-xs font-mono tabular-nums">
              <div>
                Trié : <strong>{totals.sorted}</strong>
              </div>
              <div className="text-emerald-400">
                OK : <strong>{totals.ok}</strong>
              </div>
              <div className="text-red-400">
                NOK : <strong>{totals.nok}</strong>
              </div>
              <div className="text-orange-400">
                Conformité : <strong>{totals.rate}%</strong>
              </div>
            </div>
          </div>

          {/* 4-Column Sheet Header Metadata */}
          <div className="grid grid-cols-1 md:grid-cols-12 border-b border-zinc-200 dark:border-zinc-800 text-xs">
            <div className="md:col-span-2 border-b md:border-b-0 md:border-e border-zinc-200 dark:border-zinc-800">
              <div className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-200 px-3 py-1.5 font-mono font-semibold text-[10px] uppercase tracking-wider">
                DATE
              </div>
              <div className="p-2">
                <input
                  type="date"
                  value={activeSheet.date}
                  onChange={(e) =>
                    void persistSheetUpdate({ ...activeSheet, date: e.target.value }, false)
                  }
                  className="w-full font-mono text-xs bg-transparent focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-2 border-b md:border-b-0 md:border-e border-zinc-200 dark:border-zinc-800">
              <div className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-200 px-3 py-1.5 font-mono font-semibold text-[10px] uppercase tracking-wider">
                SHIFT
              </div>
              <div className="p-2 flex items-center gap-3">
                {(['M', 'AM', 'N'] as const).map((sh) => (
                  <label key={sh} className="inline-flex items-center gap-1 cursor-pointer font-mono font-semibold">
                    <input
                      type="checkbox"
                      checked={activeSheet.shift === sh}
                      onChange={() =>
                        void persistSheetUpdate({ ...activeSheet, shift: sh }, false)
                      }
                      className="rounded border-zinc-300 text-orange-600 focus:ring-orange-500"
                    />
                    <span>{sh}</span>
                  </label>
                ))}
              </div>
            </div>

            <div className="md:col-span-4 border-b md:border-b-0 md:border-e border-zinc-200 dark:border-zinc-800">
              <div className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-200 px-3 py-1.5 font-mono font-semibold text-[10px] uppercase tracking-wider">
                CLIENT / MISSION
              </div>
              <div className="p-2 flex items-center gap-2">
                {factories.length > 0 && (
                  <select
                    value={activeSheet.factoryId}
                    onChange={(e) => {
                      const fac = factories.find((f) => f.id === e.target.value);
                      void persistSheetUpdate(
                        {
                          ...activeSheet,
                          factoryId: e.target.value,
                          clientMission: fac ? fac.name : activeSheet.clientMission,
                        },
                        false,
                      );
                    }}
                    className="px-2 py-1 text-[11px] rounded border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-[#090D14] max-w-[130px]"
                  >
                    <option value="">Site client…</option>
                    {factories.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                )}
                <input
                  type="text"
                  value={activeSheet.clientMission}
                  onChange={(e) =>
                    void persistSheetUpdate({ ...activeSheet, clientMission: e.target.value }, false)
                  }
                  placeholder="Client / Mission tri…"
                  className="flex-1 min-w-0 text-xs bg-transparent focus:outline-none"
                />
              </div>
            </div>

            <div className="md:col-span-4">
              <div className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-200 px-3 py-1.5 font-mono font-semibold text-[10px] uppercase tracking-wider">
                PRODUIT / RÉFÉRENCE
              </div>
              <div className="p-2">
                <input
                  type="text"
                  value={activeSheet.productReference}
                  onChange={(e) =>
                    void persistSheetUpdate(
                      { ...activeSheet, productReference: e.target.value },
                      false,
                    )
                  }
                  placeholder="Scanner N° Produit (P) ou saisir ID client…"
                  className="w-full font-mono text-xs bg-transparent focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Traceability Table Rows */}
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="bg-zinc-900 dark:bg-[#0B111A] text-zinc-100 text-[10px] uppercase tracking-wider font-mono border-b border-zinc-800">
                <tr>
                  <th className="text-center px-2.5 py-2.5 font-semibold w-10">N°</th>
                  <th className="text-start px-3 py-2.5 font-semibold min-w-[170px]">
                    NOM / MATRICULE INSPECTEUR
                  </th>
                  <th className="text-start px-3 py-2.5 font-semibold min-w-[115px]">DATE LOT</th>
                  <th className="text-start px-3 py-2.5 font-semibold min-w-[140px]">
                    N° TRAÇABILITÉ / SÉRIE
                  </th>
                  <th className="text-start px-3 py-2.5 font-semibold min-w-[200px]">
                    DÉSIGNATION PRODUIT
                  </th>
                  <th className="text-end px-3 py-2.5 font-semibold w-24">
                    QTÉ TRIÉE / CONTRÔLÉE
                  </th>
                  <th className="text-end px-3 py-2.5 font-semibold w-20">QTÉ OK</th>
                  <th className="text-end px-3 py-2.5 font-semibold w-20">QTÉ NOK</th>
                  <th className="text-start px-3 py-2.5 font-semibold min-w-[190px]">
                    COMMENTAIRES
                  </th>
                  <th className="w-10 px-2 py-2.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-200 dark:divide-zinc-800">
                {activeSheet.rows.length === 0 ? (
                  <tr>
                    <td colSpan={10} className="px-4 py-10 text-center text-zinc-500">
                      Aucune ligne saisie sur cette fiche FOR-INS-004. Scannez un code-barres ci-dessus ou ajoutez une ligne manuellement.
                    </td>
                  </tr>
                ) : (
                  activeSheet.rows.map((r, idx) => (
                    <tr
                      key={r.id}
                      className="hover:bg-zinc-50 dark:hover:bg-zinc-800/40"
                    >
                      <td className="px-2.5 py-2 text-center font-mono font-bold tabular-nums text-zinc-500">
                        {idx + 1}
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          value={
                            r.inspectorMatricule
                              ? `${r.inspectorName} (${r.inspectorMatricule})`
                              : r.inspectorName
                          }
                          onChange={(e) =>
                            handleUpdateSheetRow(r.id, {
                              inspectorName: e.target.value,
                              inspectorMatricule: '',
                            })
                          }
                          className="w-full px-1.5 py-1 rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-orange-500 bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="date"
                          value={r.lotDate}
                          onChange={(e) => handleUpdateSheetRow(r.id, { lotDate: e.target.value })}
                          className="w-full px-1.5 py-1 font-mono tabular-nums rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-orange-500 bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          value={r.traceabilityNumber}
                          onChange={(e) =>
                            handleUpdateSheetRow(r.id, { traceabilityNumber: e.target.value })
                          }
                          className="w-full px-1.5 py-1 font-mono font-semibold rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-orange-500 bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          value={r.productDesignation}
                          onChange={(e) =>
                            handleUpdateSheetRow(r.id, { productDesignation: e.target.value })
                          }
                          className="w-full px-1.5 py-1 rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-orange-500 bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          min={0}
                          value={r.qtySorted}
                          onChange={(e) =>
                            handleUpdateSheetRow(r.id, { qtySorted: Number(e.target.value) })
                          }
                          className="w-full px-1.5 py-1 text-end font-mono tabular-nums rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-orange-500 bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          min={0}
                          value={r.qtyOk}
                          onChange={(e) =>
                            handleUpdateSheetRow(r.id, { qtyOk: Number(e.target.value) })
                          }
                          className="w-full px-1.5 py-1 text-end font-mono tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-orange-500 bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="number"
                          min={0}
                          value={r.qtyNok}
                          onChange={(e) =>
                            handleUpdateSheetRow(r.id, { qtyNok: Number(e.target.value) })
                          }
                          className={`w-full px-1.5 py-1 text-end font-mono tabular-nums font-semibold rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-orange-500 bg-transparent focus:outline-none ${
                            r.qtyNok > 0
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-zinc-500 dark:text-zinc-400'
                          }`}
                        />
                      </td>
                      <td className="px-3 py-1.5">
                        <input
                          type="text"
                          value={r.comments}
                          onChange={(e) => handleUpdateSheetRow(r.id, { comments: e.target.value })}
                          className="w-full px-1.5 py-1 rounded border border-transparent hover:border-zinc-200 dark:hover:border-zinc-700 focus:border-orange-500 bg-transparent focus:outline-none"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteRow(r.id)}
                          className="p-1.5 text-zinc-400 hover:text-red-600"
                          aria-label={`Supprimer ligne ${idx + 1}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Sheet Footer */}
          <div className="px-4 py-3 bg-zinc-50 dark:bg-[#090D14] border-t border-zinc-200 dark:border-zinc-800 flex flex-wrap items-center justify-between gap-3 text-[11px] text-zinc-500">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleAddBlankRow}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-zinc-300 dark:border-zinc-700 bg-white dark:bg-[#111824] text-zinc-700 dark:text-zinc-200 font-semibold hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <Plus className="w-3 h-3" />
                <span>Ajouter ligne vide</span>
              </button>
              <span className="font-mono">AUTOBARRIER · FOR-INS-004 - Document à diffusion restreinte</span>
            </div>
            <div className="font-mono tabular-nums">
              {activeSheet.syncedAt
                ? `Synchronisé le ${new Date(activeSheet.syncedAt).toLocaleString('fr-FR')}`
                : `Enregistré localement (${syncState.storageEngine}) · En attente synchro`}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
