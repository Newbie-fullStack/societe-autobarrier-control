import path from 'path';
import express, { type Router } from 'express';
import multer from 'multer';
import { z } from 'zod';
import type {
  Application,
  Assignment,
  Attendance,
  Employee,
  Evaluation,
  Factory,
  Incident,
  InspectionSheet,
  JobOffer,
  LeaveRequest,
  ProductionLine,
  StaffRequest,
  User,
} from '../src/shared/types.ts';
import {
  type AuthenticatedRequest,
  canAccessFactory,
  clearSessionCookie,
  getAllowedFactoryIds,
  rateLimit,
  requireAuth,
  requireRoles,
  setSessionCookie,
  signSessionToken,
} from './auth.ts';
import {
  getDb,
  getUploadsDir,
  logActivity,
  pushNotification,
  sanitizeEmployeeForUser,
  saveDb,
  toSafeUser,
} from './db.ts';
import { hashPassword } from './seed.ts';

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, getUploadsDir()),
  filename: (_req, file, cb) => {
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_');
    cb(null, `${Date.now()}_${safeName}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.pdf' || file.mimetype === 'application/pdf' || file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Format de fichier non autorisé (PDF ou image uniquement, max 5 Mo).'));
    }
  },
});

export function createApiRouter(): Router {
  const router = express.Router();

  // ==========================
  // PUBLIC ENDPOINTS
  // ==========================
  router.get('/public/bootstrap', (_req, res) => {
    const db = getDb();
    res.json({
      settings: db.settings,
      cmsPages: db.cmsPages,
      partners: db.partners,
      testimonials: db.testimonials,
      positions: db.positions,
      stats: {
        employeesPlaced: db.employees.filter((e) => !e.deletedAt).length + 420,
        partnerFactories: db.factories.filter((f) => !f.deletedAt).length + 14,
        yearsExperience: 12,
        retentionRate: 97.4,
      },
    });
  });

  router.get('/public/job-offers', (req, res) => {
    const db = getDb();
    const { city, contractType, search } = req.query;
    let offers = db.jobOffers.filter((o) => o.published);
    if (city && typeof city === 'string' && city !== 'all') {
      offers = offers.filter((o) => o.city === city);
    }
    if (contractType && typeof contractType === 'string' && contractType !== 'all') {
      offers = offers.filter((o) => o.contractType === contractType);
    }
    if (search && typeof search === 'string' && search.trim()) {
      const q = search.toLowerCase();
      offers = offers.filter(
        (o) =>
          o.title.toLowerCase().includes(q) ||
          o.sector.toLowerCase().includes(q) ||
          o.city.toLowerCase().includes(q),
      );
    }
    res.json({ data: offers });
  });

  router.post(
    '/public/applications',
    rateLimit(15, 60 * 1000),
    upload.single('cv'),
    (req, res) => {
      const schema = z.object({
        jobOfferId: z.string().optional().nullable(),
        firstName: z.string().min(2, 'Prénom requis'),
        lastName: z.string().min(2, 'Nom requis'),
        email: z.string().email('Email invalide'),
        phone: z.string().min(8, 'Téléphone invalide'),
        cin: z.string().min(4, 'Numéro CIN requis'),
        city: z.string().min(2, 'Ville requise'),
        targetPosition: z.string().min(2, 'Poste visé requis'),
        experienceYears: z.coerce.number().min(0).max(50),
        consentLoi0908: z.union([z.literal('true'), z.literal(true)]),
        website: z.string().optional(), // honeypot
      });

      if (req.body.website && String(req.body.website).trim() !== '') {
        res.status(400).json({ error: 'Requête rejetée.' });
        return;
      }

      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({ error: 'Validation échouée', details: parsed.error.flatten().fieldErrors });
        return;
      }

      const db = getDb();
      const newApp: Application = {
        id: `app-${Date.now()}`,
        jobOfferId: parsed.data.jobOfferId || null,
        firstName: parsed.data.firstName.trim(),
        lastName: parsed.data.lastName.trim(),
        email: parsed.data.email.trim(),
        phone: parsed.data.phone.trim(),
        cin: parsed.data.cin.trim().toUpperCase(),
        city: parsed.data.city.trim(),
        targetPosition: parsed.data.targetPosition.trim(),
        experienceYears: parsed.data.experienceYears,
        cvFileName: req.file?.filename || `CV_${parsed.data.firstName}_${parsed.data.lastName}.pdf`,
        consentLoi0908: true,
        stage: 'new',
        notes: [],
        createdAt: new Date().toISOString(),
      };

      db.applications.unshift(newApp);
      saveDb();

      pushNotification({
        targetRoles: ['super_admin', 'hr_manager'],
        title: 'Nouvelle candidature reçue',
        message: `${newApp.firstName} ${newApp.lastName} a postulé pour ${newApp.targetPosition} (${newApp.city}).`,
        category: 'recruitment',
        linkTo: '/app/recruitment',
      });

      res.status(201).json({ data: newApp, message: 'Candidature enregistrée avec succès.' });
    },
  );

  router.post('/public/staff-requests', rateLimit(15, 60 * 1000), (req, res) => {
    const schema = z.object({
      companyName: z.string().min(2, 'Nom de l’entreprise requis'),
      contactName: z.string().min(2, 'Nom du contact requis'),
      contactEmail: z.string().email('Email professionnel invalide'),
      contactPhone: z.string().min(8, 'Téléphone requis'),
      city: z.string().min(2, 'Ville requise'),
      positionId: z.string().min(1),
      profilesCount: z.coerce.number().int().min(1).max(200),
      startDate: z.string().min(4),
      durationMonths: z.coerce.number().int().min(1).max(60),
      shiftPreference: z.string().min(2),
      notes: z.string().optional().default(''),
      website: z.string().optional(),
    });

    if (req.body.website && String(req.body.website).trim() !== '') {
      res.status(400).json({ error: 'Requête rejetée.' });
      return;
    }

    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ error: 'Validation échouée', details: parsed.error.flatten().fieldErrors });
      return;
    }

    const db = getDb();
    const pos = db.positions.find((p) => p.id === parsed.data.positionId);

    const requestItem: StaffRequest = {
      id: `sr-${Date.now()}`,
      factoryId: null,
      companyName: parsed.data.companyName,
      contactName: parsed.data.contactName,
      contactEmail: parsed.data.contactEmail,
      contactPhone: parsed.data.contactPhone,
      city: parsed.data.city,
      positionId: parsed.data.positionId,
      positionTitle: pos?.title || 'Opérateur Industriel',
      profilesCount: parsed.data.profilesCount,
      startDate: parsed.data.startDate,
      durationMonths: parsed.data.durationMonths,
      shiftPreference: parsed.data.shiftPreference,
      notes: parsed.data.notes,
      status: 'pending',
      linkedAssignmentIds: [],
      createdAt: new Date().toISOString(),
    };

    db.staffRequests.unshift(requestItem);
    saveDb();

    pushNotification({
      targetRoles: ['super_admin', 'hr_manager'],
      title: `Demande de personnel (${requestItem.profilesCount} profils)`,
      message: `${requestItem.companyName} (${requestItem.city}) recherche ${requestItem.profilesCount}× ${requestItem.positionTitle}.`,
      category: 'staff_request',
      linkTo: '/app/staff-requests',
    });

    res.status(201).json({ data: requestItem });
  });

  router.post('/public/contact', rateLimit(15, 60 * 1000), (req, res) => {
    const schema = z.object({
      name: z.string().min(2),
      company: z.string().optional().default(''),
      email: z.string().email(),
      phone: z.string().min(6),
      subject: z.string().min(2),
      message: z.string().min(5),
      website: z.string().optional(),
    });
    if (req.body.website && String(req.body.website).trim() !== '') {
      res.status(400).json({ error: 'Requête rejetée.' });
      return;
    }
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ error: 'Veuillez vérifier les champs saisis.' });
      return;
    }
    const db = getDb();
    const msg = {
      id: `msg-${Date.now()}`,
      name: parsed.data.name,
      company: parsed.data.company,
      email: parsed.data.email,
      phone: parsed.data.phone,
      subject: parsed.data.subject,
      message: parsed.data.message,
      createdAt: new Date().toISOString(),
    };
    db.contactMessages.unshift(msg);
    saveDb();
    res.status(201).json({ data: msg });
  });

  // ==========================
  // AUTHENTICATION
  // ==========================
  router.post('/login', rateLimit(20, 60 * 1000), (req, res) => {
    const schema = z.object({
      email: z.string().email(),
      password: z.string().min(4),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ error: 'Email et mot de passe requis.' });
      return;
    }

    const db = getDb();
    const user = db.users.find(
      (u) => u.email.toLowerCase() === parsed.data.email.toLowerCase() && u.active,
    );
    if (!user || user.passwordHash !== hashPassword(parsed.data.password)) {
      res.status(401).json({ error: 'Identifiants incorrects.' });
      return;
    }

    const safeUser = toSafeUser(user);
    const token = signSessionToken(safeUser);
    setSessionCookie(res, token);

    logActivity({
      userId: safeUser.id,
      userName: safeUser.name,
      userRole: safeUser.role,
      action: 'CONNEXION',
      entityType: 'auth',
      entityId: safeUser.id,
      details: `Connexion réussie (${safeUser.role}).`,
    });

    res.json({ user: safeUser, token });
  });

  router.post('/logout', (req: AuthenticatedRequest, res) => {
    clearSessionCookie(res);
    res.json({ ok: true });
  });

  router.get('/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // ==========================
  // PROTECTED METADATA & DASHBOARD
  // ==========================
  router.get('/meta', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const allowedFactoryIds = getAllowedFactoryIds(viewer);
    const factories = db.factories.filter(
      (f) => !f.deletedAt && (allowedFactoryIds === null || allowedFactoryIds.includes(f.id)),
    );
    const productionLines = db.productionLines.filter(
      (l) => allowedFactoryIds === null || allowedFactoryIds.includes(l.factoryId),
    );
    res.json({
      positions: db.positions,
      shifts: db.shifts,
      factories,
      productionLines,
      settings: db.settings,
    });
  });

  router.get('/dashboard/stats', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const allowedFactoryIds = getAllowedFactoryIds(viewer);
    const requestedFactoryId =
      typeof req.query.factoryId === 'string' && req.query.factoryId && req.query.factoryId !== 'all'
        ? req.query.factoryId
        : null;
    const requestedShiftId =
      typeof req.query.shiftId === 'string' && req.query.shiftId && req.query.shiftId !== 'all'
        ? req.query.shiftId
        : null;
    const dateFrom =
      typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : null;
    const dateTo =
      typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : null;

    if (requestedFactoryId && !canAccessFactory(viewer, requestedFactoryId)) {
      res.status(403).json({ error: 'Accès usine non autorisé.' });
      return;
    }

    const scopedFactories = db.factories.filter(
      (f) =>
        !f.deletedAt &&
        (allowedFactoryIds === null || allowedFactoryIds.includes(f.id)) &&
        (!requestedFactoryId || f.id === requestedFactoryId),
    );
    const scopedFactorySet = new Set(scopedFactories.map((f) => f.id));

    const activeAssignments = db.assignments.filter(
      (a) =>
        a.status === 'active' &&
        scopedFactorySet.has(a.factoryId) &&
        (!requestedShiftId || a.shiftId === requestedShiftId) &&
        (!dateFrom || !a.endDate || a.endDate >= dateFrom) &&
        (!dateTo || a.startDate <= dateTo),
    );
    const assignedEmployeeIds = new Set(activeAssignments.map((a) => a.employeeId));

    const allEmployees = db.employees.filter((e) => !e.deletedAt);
    const scopedEmployees =
      allowedFactoryIds === null && !requestedFactoryId && !requestedShiftId
        ? allEmployees
        : allEmployees.filter((e) => assignedEmployeeIds.has(e.id));

    const scopedAttendances = db.attendances.filter(
      (a) =>
        scopedFactorySet.has(a.factoryId) &&
        (!requestedShiftId || a.shiftId === requestedShiftId) &&
        (!dateFrom || a.date >= dateFrom) &&
        (!dateTo || a.date <= dateTo),
    );

    const latestDate =
      scopedAttendances.reduce((max, a) => (a.date > max ? a.date : max), '') ||
      db.attendances.reduce((max, a) => (a.date > max ? a.date : max), '') ||
      new Date().toISOString().slice(0, 10);

    const latestDayAttendances = scopedAttendances.filter((a) => a.date === latestDate);
    const presentToday = latestDayAttendances.filter(
      (a) => a.status === 'present' || a.status === 'late',
    ).length;
    const absentToday = latestDayAttendances.filter((a) => a.status === 'absent').length;
    const attendanceRate =
      latestDayAttendances.length > 0
        ? Math.round((presentToday / latestDayAttendances.length) * 1000) / 10
        : 0;

    // 30-day trend (global + per factory)
    const byDate = new Map<string, { present: number; absent: number; late: number; total: number }>();
    const byDateFactory = new Map<string, Map<string, { present: number; total: number }>>();

    for (const att of scopedAttendances) {
      const curr = byDate.get(att.date) || { present: 0, absent: 0, late: 0, total: 0 };
      curr.total += 1;
      if (att.status === 'present') curr.present += 1;
      else if (att.status === 'late') curr.late += 1;
      else if (att.status === 'absent') curr.absent += 1;
      byDate.set(att.date, curr);

      let facMap = byDateFactory.get(att.date);
      if (!facMap) {
        facMap = new Map();
        byDateFactory.set(att.date, facMap);
      }
      const facCurr = facMap.get(att.factoryId) || { present: 0, total: 0 };
      facCurr.total += 1;
      if (att.status === 'present' || att.status === 'late') facCurr.present += 1;
      facMap.set(att.factoryId, facCurr);
    }

    const sortedDatesAll = Array.from(byDate.keys()).sort((a, b) => a.localeCompare(b));
    const sortedDates = dateFrom || dateTo ? sortedDatesAll : sortedDatesAll.slice(-30);

    const attendanceTrend = sortedDates.map((date) => {
      const counts = byDate.get(date)!;
      return {
        date: date.slice(5),
        rate: counts.total > 0 ? Math.round(((counts.present + counts.late) / counts.total) * 100) : 0,
        present: counts.present + counts.late,
        absent: counts.absent,
      };
    });

    const factoryTotals = new Map<string, { present: number; total: number }>();
    const attendanceByFactorySeries = sortedDates.map((date) => {
      const counts = byDate.get(date)!;
      const facMap = byDateFactory.get(date);
      const point: Record<string, string | number | null> = {
        date: date.slice(5),
        fullDate: date,
        overall:
          counts.total > 0
            ? Math.round(((counts.present + counts.late) / counts.total) * 1000) / 10
            : 0,
      };
      for (const fac of scopedFactories) {
        const fc = facMap?.get(fac.id);
        if (fc && fc.total > 0) {
          point[fac.id] = Math.round((fc.present / fc.total) * 1000) / 10;
          point[`${fac.id}_counts`] = `${fc.present}/${fc.total}`;
          const agg = factoryTotals.get(fac.id) || { present: 0, total: 0 };
          agg.present += fc.present;
          agg.total += fc.total;
          factoryTotals.set(fac.id, agg);
        } else {
          point[fac.id] = null;
          point[`${fac.id}_counts`] = '0/0';
        }
      }
      return point;
    });

    const attendanceFactoriesMeta = scopedFactories.map((fac) => {
      const agg = factoryTotals.get(fac.id);
      const avgRate =
        agg && agg.total > 0 ? Math.round((agg.present / agg.total) * 1000) / 10 : 0;
      return {
        id: fac.id,
        name: fac.name,
        shortName: fac.name.split(' ').slice(0, 2).join(' '),
        city: fac.city,
        avgRate,
      };
    });

    // Headcount by factory (respects shiftId when filtered)
    const headcountByFactory = scopedFactories.map((f) => {
      const facAsgs = activeAssignments.filter((a) => a.factoryId === f.id);
      const facLines = db.productionLines.filter((l) => l.factoryId === f.id);
      const totalQuota = facLines.reduce((sum, l) => {
        if (requestedShiftId === 'shift-matin') return sum + l.quotaMorning;
        if (requestedShiftId === 'shift-aprem') return sum + l.quotaAfternoon;
        if (requestedShiftId === 'shift-nuit') return sum + l.quotaNight;
        return sum + l.quotaMorning + l.quotaAfternoon + l.quotaNight;
      }, 0);
      return {
        factoryId: f.id,
        name: f.city,
        fullName: f.name,
        assigned: facAsgs.length,
        quota: totalQuota,
        unfilled: Math.max(0, totalQuota - facAsgs.length),
      };
    });

    const totalUnfilled = headcountByFactory.reduce((acc, f) => acc + f.unfilled, 0);

    // Workshop (production line) quota exceedance alerts
    const quotaAlerts = scopedFactories
      .flatMap((fac) => {
        const facLines = db.productionLines.filter((l) => l.factoryId === fac.id);
        return facLines
          .map((line) => {
            const lineAsgs = activeAssignments.filter((a) => a.productionLineId === line.id);
            const assignedTotal = lineAsgs.length;
            const totalQuota =
              requestedShiftId === 'shift-matin'
                ? line.quotaMorning
                : requestedShiftId === 'shift-aprem'
                  ? line.quotaAfternoon
                  : requestedShiftId === 'shift-nuit'
                    ? line.quotaNight
                    : line.quotaMorning + line.quotaAfternoon + line.quotaNight;

            const shiftChecks = [
              {
                shiftId: 'shift-matin',
                shiftLabel: 'Matin',
                assigned: lineAsgs.filter((a) => a.shiftId === 'shift-matin').length,
                quota: line.quotaMorning,
              },
              {
                shiftId: 'shift-aprem',
                shiftLabel: 'Après-midi',
                assigned: lineAsgs.filter((a) => a.shiftId === 'shift-aprem').length,
                quota: line.quotaAfternoon,
              },
              {
                shiftId: 'shift-nuit',
                shiftLabel: 'Nuit',
                assigned: lineAsgs.filter((a) => a.shiftId === 'shift-nuit').length,
                quota: line.quotaNight,
              },
            ].filter((s) => !requestedShiftId || s.shiftId === requestedShiftId);

            const exceededShifts = shiftChecks
              .filter((s) => s.assigned > s.quota)
              .map((s) => ({ ...s, excess: s.assigned - s.quota }));

            if (assignedTotal <= totalQuota && exceededShifts.length === 0) {
              return null;
            }

            const totalExcess = Math.max(0, assignedTotal - totalQuota);
            const maxShiftExcess = exceededShifts.reduce((m, s) => Math.max(m, s.excess), 0);

            return {
              lineId: line.id,
              lineCode: line.code,
              lineName: line.name,
              factoryId: fac.id,
              factoryName: fac.name,
              factoryCity: fac.city,
              assignedTotal,
              totalQuota,
              totalExcess,
              maxExcess: Math.max(totalExcess, maxShiftExcess),
              severity: (assignedTotal > totalQuota ? 'critical' : 'warning') as 'critical' | 'warning',
              exceededShifts,
            };
          })
          .filter((item): item is NonNullable<typeof item> => item !== null);
      })
      .sort((a, b) => {
        if (a.severity !== b.severity) return a.severity === 'critical' ? -1 : 1;
        return b.maxExcess - a.maxExcess;
      });

    // Expiring documents within 30 days
    const nowMs = new Date('2026-12-09T12:00:00Z').getTime();
    const in30DaysMs = nowMs + 30 * 24 * 60 * 60 * 1000;
    const expiringDocsCount =
      allowedFactoryIds === null
        ? allEmployees.reduce((count, emp) => {
            const hasExp = emp.documents.some((doc) => {
              if (!doc.expiresAt) return false;
              const t = new Date(doc.expiresAt).getTime();
              return t <= in30DaysMs;
            });
            return count + (hasExp ? 1 : 0);
          }, 0)
        : 0;

    const pendingApplications =
      viewer.role === 'super_admin' || viewer.role === 'hr_manager'
        ? db.applications.filter((a) => a.stage === 'new' || a.stage === 'screening').length
        : 0;

    const pendingLeaves =
      viewer.role === 'super_admin' || viewer.role === 'hr_manager'
        ? db.leaveRequests.filter((l) => l.status === 'pending').length
        : 0;

    const operatorsCount = scopedEmployees.filter((e) => e.category === 'operator').length;
    const qcCount = scopedEmployees.filter((e) => e.category === 'quality_controller').length;

    res.json({
      kpis: {
        totalEmployees: scopedEmployees.length,
        onMissionCount: activeAssignments.length,
        availableCount: allEmployees.filter((e) => e.status === 'available').length,
        attendanceRate,
        absentToday,
        unfilledPositions: totalUnfilled,
        pendingApplications,
        expiringDocsCount,
        pendingLeaves,
        latestDate,
      },
      quotaAlerts,
      attendanceTrend,
      attendanceByFactory: {
        factories: attendanceFactoriesMeta,
        series: attendanceByFactorySeries,
      },
      headcountByFactory,
      categorySplit: [
        { name: 'Opérateurs Machine', value: operatorsCount },
        { name: 'Contrôleurs Qualité', value: qcCount },
      ],
    });
  });

  // ==========================
  // FACTORIES
  // ==========================
  router.get('/factories', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const allowed = getAllowedFactoryIds(req.authUser!);
    const requestedShiftId =
      typeof req.query.shiftId === 'string' && req.query.shiftId && req.query.shiftId !== 'all'
        ? req.query.shiftId
        : null;
    const dateFrom =
      typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : null;
    const dateTo =
      typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : null;

    const factories = db.factories
      .filter((f) => !f.deletedAt && (allowed === null || allowed.includes(f.id)))
      .map((f) => ({
        ...f,
        lines: db.productionLines.filter((l) => l.factoryId === f.id),
        activeHeadcount: db.assignments.filter(
          (a) =>
            a.factoryId === f.id &&
            a.status === 'active' &&
            (!requestedShiftId || a.shiftId === requestedShiftId) &&
            (!dateFrom || !a.endDate || a.endDate >= dateFrom) &&
            (!dateTo || a.startDate <= dateTo),
        ).length,
      }));
    res.json({ data: factories });
  });

  router.post('/factories', requireAuth, requireRoles('super_admin', 'hr_manager'), (req: AuthenticatedRequest, res) => {
    const schema = z.object({
      name: z.string().min(2),
      ice: z.string().min(10),
      sector: z.string().min(2),
      city: z.string().min(2),
      address: z.string().min(4),
      contactName: z.string().min(2),
      contactPhone: z.string().min(6),
      contactEmail: z.string().email(),
      contractStart: z.string(),
      contractEnd: z.string(),
      contractRef: z.string().min(3),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(422).json({ error: 'Données usine invalides', details: parsed.error.flatten().fieldErrors });
      return;
    }

    const db = getDb();
    const newFac: Factory = {
      id: `fac-${Date.now()}`,
      ...parsed.data,
      coordinates: { lat: 35.75, lng: -5.83 },
      status: 'active',
      positionRates: db.positions.map((p) => ({
        positionId: p.id,
        hourlyRateMad: p.category === 'quality_controller' ? 52 : 42,
        overtimeMultiplier: 1.25,
      })),
      deletedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.factories.unshift(newFac);
    // Default production line
    const defaultLine: ProductionLine = {
      id: `line-${Date.now()}`,
      factoryId: newFac.id,
      name: 'Ligne Principale L1',
      code: `${parsed.data.city.slice(0, 3).toUpperCase()}-L1`,
      sector: parsed.data.sector,
      quotaMorning: 6,
      quotaAfternoon: 6,
      quotaNight: 4,
    };
    db.productionLines.push(defaultLine);
    saveDb();

    logActivity({
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      action: 'USINE_CREEE',
      entityType: 'factory',
      entityId: newFac.id,
      details: `Création de l'usine ${newFac.name} (${newFac.city}).`,
    });

    res.status(201).json({ data: newFac });
  });

  router.post(
    '/factories/:id/lines',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const fac = db.factories.find((f) => f.id === req.params.id && !f.deletedAt);
      if (!fac) {
        res.status(404).json({ error: 'Usine introuvable' });
        return;
      }
      const line: ProductionLine = {
        id: `line-${Date.now()}`,
        factoryId: fac.id,
        name: String(req.body.name || 'Nouvelle Ligne'),
        code: String(req.body.code || `L-${Date.now().toString().slice(-3)}`),
        sector: fac.sector,
        quotaMorning: Number(req.body.quotaMorning || 5),
        quotaAfternoon: Number(req.body.quotaAfternoon || 5),
        quotaNight: Number(req.body.quotaNight || 3),
      };
      db.productionLines.push(line);
      saveDb();
      res.status(201).json({ data: line });
    },
  );

  // ==========================
  // EMPLOYEES
  // ==========================
  router.get('/employees', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const allowedFactoryIds = getAllowedFactoryIds(viewer);

    let list = db.employees.filter((e) => !e.deletedAt);
    if (viewer.role === 'employee') {
      list = list.filter((e) => e.id === viewer.employeeId);
    } else if (allowedFactoryIds !== null) {
      const assignedIds = new Set(
        db.assignments
          .filter((a) => a.status === 'active' && allowedFactoryIds.includes(a.factoryId))
          .map((a) => a.employeeId),
      );
      list = list.filter((e) => assignedIds.has(e.id));
    }

    const { search, status, category, factoryId, shiftId, dateFrom, dateTo } = req.query;
    if (search && typeof search === 'string' && search.trim()) {
      const q = search.toLowerCase();
      list = list.filter(
        (e) =>
          e.matricule.toLowerCase().includes(q) ||
          `${e.firstName} ${e.lastName}`.toLowerCase().includes(q) ||
          e.city.toLowerCase().includes(q) ||
          e.skills.some((s) => s.toLowerCase().includes(q)),
      );
    }
    if (status && typeof status === 'string' && status !== 'all') {
      list = list.filter((e) => e.status === status);
    }
    if (category && typeof category === 'string' && category !== 'all') {
      list = list.filter((e) => e.category === category);
    }
    if (factoryId && typeof factoryId === 'string' && factoryId !== 'all') {
      const empInFac = new Set(
        db.assignments
          .filter((a) => a.status === 'active' && a.factoryId === factoryId)
          .map((a) => a.employeeId),
      );
      list = list.filter((e) => empInFac.has(e.id));
    }
    if (shiftId && typeof shiftId === 'string' && shiftId !== 'all') {
      const empInShift = new Set(
        db.assignments
          .filter((a) => a.status === 'active' && a.shiftId === shiftId)
          .map((a) => a.employeeId),
      );
      list = list.filter((e) => empInShift.has(e.id));
    }
    if ((typeof dateFrom === 'string' && dateFrom) || (typeof dateTo === 'string' && dateTo)) {
      const from = typeof dateFrom === 'string' && dateFrom ? dateFrom : null;
      const to = typeof dateTo === 'string' && dateTo ? dateTo : null;
      const activeInRange = new Set<string>();
      for (const a of db.assignments) {
        if (a.status !== 'active') continue;
        const okFrom = !from || !a.endDate || a.endDate >= from;
        const okTo = !to || a.startDate <= to;
        if (okFrom && okTo) activeInRange.add(a.employeeId);
      }
      for (const att of db.attendances) {
        if ((!from || att.date >= from) && (!to || att.date <= to)) {
          activeInRange.add(att.employeeId);
        }
      }
      list = list.filter((e) => {
        const hireOk = (!from || e.hireDate >= from) && (!to || e.hireDate <= to);
        return hireOk || activeInRange.has(e.id);
      });
    }

    const enriched = list.map((e) => {
      const activeAsg = db.assignments.find((a) => a.employeeId === e.id && a.status === 'active');
      const factory = activeAsg ? db.factories.find((f) => f.id === activeAsg.factoryId) : null;
      const shift = activeAsg ? db.shifts.find((s) => s.id === activeAsg.shiftId) : null;
      const position = db.positions.find((p) => p.id === (activeAsg?.positionId || e.positionId));
      return {
        ...sanitizeEmployeeForUser(e, viewer),
        currentAssignment: activeAsg || null,
        currentFactoryName: factory?.name || null,
        currentFactoryCity: factory?.city || null,
        currentShiftName: shift?.name || null,
        positionTitle: position?.title || '',
      };
    });

    res.json({ data: enriched, total: enriched.length });
  });

  router.post(
    '/employees',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        firstName: z.string().min(2),
        lastName: z.string().min(2),
        cin: z.string().min(4),
        phone: z.string().min(6),
        email: z.string().email(),
        city: z.string().min(2),
        contractType: z.enum(['CDI', 'CDD', 'Intérim', 'ANAPEC']),
        positionId: z.string().min(1),
        skills: z.array(z.string()).optional().default([]),
        machines: z.array(z.string()).optional().default([]),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({ error: 'Données employé invalides', details: parsed.error.flatten().fieldErrors });
        return;
      }

      const db = getDb();
      const nextNum = String(db.employees.length + 1).padStart(3, '0');
      const matricule = `AB-2026-${nextNum}`;
      const pos = db.positions.find((p) => p.id === parsed.data.positionId);

      const newEmp: Employee = {
        id: `emp-${Date.now()}`,
        matricule,
        firstName: parsed.data.firstName,
        lastName: parsed.data.lastName,
        cin: parsed.data.cin.toUpperCase(),
        phone: parsed.data.phone,
        email: parsed.data.email,
        city: parsed.data.city,
        address: parsed.data.city,
        hireDate: new Date().toISOString().slice(0, 10),
        contractType: parsed.data.contractType,
        positionId: parsed.data.positionId,
        category: pos?.category || 'operator',
        skills: parsed.data.skills,
        machines: parsed.data.machines,
        certifications: ['Sécurité Machine & EPI'],
        status: 'available',
        leaveBalanceDays: db.settings.defaultLeaveDaysPerYear,
        documents: [
          {
            id: `doc-${Date.now()}`,
            type: 'Contrat',
            label: `Contrat ${parsed.data.contractType} — ${matricule}`,
            fileName: `contrat_${matricule.toLowerCase()}.pdf`,
            uploadedAt: new Date().toISOString().slice(0, 10),
          },
        ],
        deletedAt: null,
        createdAt: new Date().toISOString(),
      };
      db.employees.unshift(newEmp);

      // Provision employee portal login
      const newUser: User = {
        id: `user-${Date.now()}`,
        name: `${newEmp.firstName} ${newEmp.lastName}`,
        email: newEmp.email,
        passwordHash: hashPassword('AutoBarriere2026!'),
        role: 'employee',
        employeeId: newEmp.id,
        avatarInitials: `${newEmp.firstName[0]}${newEmp.lastName[0]}`.toUpperCase(),
        active: true,
        createdAt: new Date().toISOString(),
      };
      db.users.push(newUser);
      saveDb();

      logActivity({
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'EMPLOYE_CREE',
        entityType: 'employee',
        entityId: newEmp.id,
        details: `Création fiche employé ${matricule} (${newEmp.firstName} ${newEmp.lastName}).`,
      });

      res.status(201).json({ data: newEmp });
    },
  );

  router.patch(
    '/employees/:id',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const emp = db.employees.find((e) => e.id === req.params.id && !e.deletedAt);
      if (!emp) {
        res.status(404).json({ error: 'Employé introuvable' });
        return;
      }
      const allowedFields = ['status', 'contractType', 'phone', 'city', 'skills', 'machines'] as const;
      for (const field of allowedFields) {
        if (req.body[field] !== undefined) {
          (emp as unknown as Record<string, unknown>)[field] = req.body[field];
        }
      }
      saveDb();
      res.json({ data: emp });
    },
  );

  router.delete(
    '/employees/:id',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const emp = db.employees.find((e) => e.id === req.params.id && !e.deletedAt);
      if (!emp) {
        res.status(404).json({ error: 'Employé introuvable' });
        return;
      }
      emp.deletedAt = new Date().toISOString();
      emp.status = 'exited';
      saveDb();
      logActivity({
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'EMPLOYE_ARCHIVE',
        entityType: 'employee',
        entityId: emp.id,
        details: `Archivage (soft delete) de ${emp.matricule}.`,
      });
      res.json({ ok: true });
    },
  );

  // ==========================
  // ASSIGNMENTS & PLANNING
  // ==========================
  router.get('/assignments', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const allowed = getAllowedFactoryIds(viewer);

    let list = db.assignments;
    if (viewer.role === 'employee') {
      list = list.filter((a) => a.employeeId === viewer.employeeId);
    } else if (allowed !== null) {
      list = list.filter((a) => allowed.includes(a.factoryId));
    }

    const { factoryId, status, shiftId, dateFrom, dateTo } = req.query;
    if (factoryId && typeof factoryId === 'string' && factoryId !== 'all') {
      list = list.filter((a) => a.factoryId === factoryId);
    }
    if (status && typeof status === 'string' && status !== 'all') {
      list = list.filter((a) => a.status === status);
    }
    if (shiftId && typeof shiftId === 'string' && shiftId !== 'all') {
      list = list.filter((a) => a.shiftId === shiftId);
    }
    if (typeof dateFrom === 'string' && dateFrom) {
      list = list.filter((a) => !a.endDate || a.endDate >= dateFrom);
    }
    if (typeof dateTo === 'string' && dateTo) {
      list = list.filter((a) => a.startDate <= dateTo);
    }

    const enriched = list.map((a) => {
      const emp = db.employees.find((e) => e.id === a.employeeId);
      const fac = db.factories.find((f) => f.id === a.factoryId);
      const line = db.productionLines.find((l) => l.id === a.productionLineId);
      const pos = db.positions.find((p) => p.id === a.positionId);
      const shift = db.shifts.find((s) => s.id === a.shiftId);
      return {
        ...a,
        employeeName: emp ? `${emp.firstName} ${emp.lastName}` : 'Inconnu',
        employeeMatricule: emp?.matricule || '',
        factoryName: fac?.name || '',
        factoryCity: fac?.city || '',
        lineName: line?.name || '',
        positionTitle: pos?.title || '',
        shiftName: shift?.name || '',
        shiftCode: shift?.code || 'MATIN',
      };
    });

    res.json({ data: enriched });
  });

  router.post(
    '/assignments',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const schema = z.object({
        employeeId: z.string().min(1),
        factoryId: z.string().min(1),
        productionLineId: z.string().min(1),
        positionId: z.string().min(1),
        shiftId: z.string().min(1),
        startDate: z.string().min(4),
        endDate: z.string().nullable().optional(),
        notes: z.string().optional(),
      });
      const parsed = schema.safeParse(req.body);
      if (!parsed.success) {
        res.status(422).json({ error: 'Données affectation invalides.' });
        return;
      }

      const db = getDb();
      const emp = db.employees.find((e) => e.id === parsed.data.employeeId && !e.deletedAt);
      if (!emp) {
        res.status(404).json({ error: 'Employé introuvable.' });
        return;
      }

      // Conflict detection: only one active assignment allowed per employee
      const activeConflict = db.assignments.find(
        (a) => a.employeeId === emp.id && a.status === 'active',
      );
      if (activeConflict) {
        const fac = db.factories.find((f) => f.id === activeConflict.factoryId);
        res.status(409).json({
          error: `Conflit détecté : ${emp.firstName} ${emp.lastName} (${emp.matricule}) est déjà affecté(e) activement chez ${fac?.name || 'une autre usine'}. Utilisez "Transférer" pour réaffecter.`,
        });
        return;
      }

      // Quota warning check
      const line = db.productionLines.find((l) => l.id === parsed.data.productionLineId);
      const currentShiftCount = db.assignments.filter(
        (a) =>
          a.productionLineId === parsed.data.productionLineId &&
          a.shiftId === parsed.data.shiftId &&
          a.status === 'active',
      ).length;

      let quotaWarning: string | null = null;
      if (line) {
        const quota =
          parsed.data.shiftId === 'shift-matin'
            ? line.quotaMorning
            : parsed.data.shiftId === 'shift-aprem'
              ? line.quotaAfternoon
              : line.quotaNight;
        if (currentShiftCount >= quota) {
          quotaWarning = `Attention : quota équipe atteint (${currentShiftCount + 1}/${quota}) sur ${line.name}.`;
        }
      }

      const newAsg: Assignment = {
        id: `asg-${Date.now()}`,
        employeeId: emp.id,
        factoryId: parsed.data.factoryId,
        productionLineId: parsed.data.productionLineId,
        positionId: parsed.data.positionId,
        shiftId: parsed.data.shiftId,
        startDate: parsed.data.startDate,
        endDate: parsed.data.endDate || null,
        status: 'active',
        notes: parsed.data.notes,
        createdAt: new Date().toISOString(),
      };

      db.assignments.unshift(newAsg);
      emp.status = 'on_mission';
      saveDb();

      logActivity({
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'AFFECTATION_CREEE',
        entityType: 'assignment',
        entityId: newAsg.id,
        details: `Affectation de ${emp.matricule} sur ${line?.name || parsed.data.factoryId}.`,
      });

      res.status(201).json({ data: newAsg, warning: quotaWarning });
    },
  );

  router.post(
    '/assignments/:id/transfer',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const oldAsg = db.assignments.find((a) => a.id === req.params.id);
      if (!oldAsg) {
        res.status(404).json({ error: 'Affectation introuvable.' });
        return;
      }

      const { factoryId, productionLineId, positionId, shiftId, startDate, notes } = req.body;
      if (!factoryId || !productionLineId || !positionId || !shiftId) {
        res.status(422).json({ error: 'Champs de transfert incomplets.' });
        return;
      }

      oldAsg.status = 'transferred';
      oldAsg.endDate = startDate || new Date().toISOString().slice(0, 10);

      const newAsg: Assignment = {
        id: `asg-${Date.now()}`,
        employeeId: oldAsg.employeeId,
        factoryId,
        productionLineId,
        positionId,
        shiftId,
        startDate: startDate || new Date().toISOString().slice(0, 10),
        endDate: null,
        status: 'active',
        notes: notes || 'Transfert inter-usines',
        createdAt: new Date().toISOString(),
      };
      db.assignments.unshift(newAsg);
      saveDb();

      logActivity({
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'TRANSFERT_EMPLOYE',
        entityType: 'assignment',
        entityId: newAsg.id,
        details: `Transfert de l'employé ${oldAsg.employeeId} vers l'usine ${factoryId}.`,
      });

      res.json({ data: newAsg });
    },
  );

  router.patch(
    '/assignments/:id',
    requireAuth,
    requireRoles('super_admin', 'hr_manager', 'supervisor'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const asg = db.assignments.find((a) => a.id === req.params.id);
      if (!asg) {
        res.status(404).json({ error: 'Affectation introuvable' });
        return;
      }
      if (!canAccessFactory(req.authUser!, asg.factoryId)) {
        res.status(403).json({ error: 'Accès refusé à cette usine.' });
        return;
      }
      if (req.body.shiftId) asg.shiftId = req.body.shiftId;
      if (req.body.productionLineId) asg.productionLineId = req.body.productionLineId;
      if (req.body.status) {
        asg.status = req.body.status;
        if (req.body.status === 'completed' || req.body.status === 'cancelled') {
          const emp = db.employees.find((e) => e.id === asg.employeeId);
          if (emp) emp.status = 'available';
        }
      }
      saveDb();
      res.json({ data: asg });
    },
  );

  // ==========================
  // ATTENDANCES
  // ==========================
  router.get('/attendances', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const allowed = getAllowedFactoryIds(viewer);

    let list = db.attendances;
    if (viewer.role === 'employee') {
      list = list.filter((a) => a.employeeId === viewer.employeeId);
    } else if (allowed !== null) {
      list = list.filter((a) => allowed.includes(a.factoryId));
    }

    const { date, factoryId, month, shiftId, dateFrom, dateTo } = req.query;
    if (factoryId && typeof factoryId === 'string' && factoryId !== 'all') {
      if (allowed !== null && !allowed.includes(factoryId)) {
        res.status(403).json({ error: 'Accès usine non autorisé.' });
        return;
      }
      list = list.filter((a) => a.factoryId === factoryId);
    }
    if (shiftId && typeof shiftId === 'string' && shiftId !== 'all') {
      list = list.filter((a) => a.shiftId === shiftId);
    }
    if (date && typeof date === 'string') {
      list = list.filter((a) => a.date === date);
    }
    if (month && typeof month === 'string' && month !== 'all') {
      list = list.filter((a) => a.date.startsWith(month));
    }
    if (typeof dateFrom === 'string' && dateFrom) {
      list = list.filter((a) => a.date >= dateFrom);
    }
    if (typeof dateTo === 'string' && dateTo) {
      list = list.filter((a) => a.date <= dateTo);
    }

    const enriched = list.slice(0, 500).map((a) => {
      const emp = db.employees.find((e) => e.id === a.employeeId);
      const fac = db.factories.find((f) => f.id === a.factoryId);
      const shift = db.shifts.find((s) => s.id === a.shiftId);
      return {
        ...a,
        employeeName: emp ? `${emp.firstName} ${emp.lastName}` : '',
        employeeMatricule: emp?.matricule || '',
        factoryName: fac?.name || '',
        shiftName: shift?.name || '',
      };
    });

    res.json({ data: enriched });
  });

  router.post(
    '/attendances/bulk',
    requireAuth,
    requireRoles('super_admin', 'hr_manager', 'supervisor', 'factory_manager'),
    (req: AuthenticatedRequest, res) => {
      const records = Array.isArray(req.body.records) ? req.body.records : [];
      if (records.length === 0) {
        res.status(422).json({ error: 'Aucun pointage fourni.' });
        return;
      }

      const db = getDb();
      const viewer = req.authUser!;
      let upserted = 0;

      for (const rec of records) {
        if (!canAccessFactory(viewer, rec.factoryId)) {
          res.status(403).json({ error: 'Accès refusé pour cette usine.' });
          return;
        }
        const existing = db.attendances.find(
          (a) => a.employeeId === rec.employeeId && a.date === rec.date,
        );
        if (existing) {
          existing.status = rec.status;
          existing.normalHours = Number(rec.normalHours ?? 8);
          existing.overtimeHours = Number(rec.overtimeHours ?? 0);
          existing.checkIn = rec.checkIn ?? existing.checkIn;
          existing.checkOut = rec.checkOut ?? existing.checkOut;
          existing.validatedBy = viewer.id;
          existing.validatedAt = new Date().toISOString();
        } else {
          const item: Attendance = {
            id: `att-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            employeeId: rec.employeeId,
            factoryId: rec.factoryId,
            shiftId: rec.shiftId || 'shift-matin',
            date: rec.date,
            status: rec.status || 'present',
            checkIn: rec.status === 'absent' || rec.status === 'justified' ? null : '06:00',
            checkOut: rec.status === 'absent' || rec.status === 'justified' ? null : '14:00',
            normalHours: rec.status === 'absent' || rec.status === 'justified' ? 0 : Number(rec.normalHours ?? 8),
            overtimeHours: Number(rec.overtimeHours ?? 0),
            validatedBy: viewer.id,
            validatedAt: new Date().toISOString(),
          };
          db.attendances.unshift(item);
        }
        upserted += 1;
      }

      saveDb();
      logActivity({
        userId: viewer.id,
        userName: viewer.name,
        userRole: viewer.role,
        action: 'POINTAGE_SAISI',
        entityType: 'attendance',
        entityId: String(records[0]?.date || ''),
        details: `${upserted} pointage(s) enregistré(s) / mis à jour.`,
      });

      res.json({ upserted });
    },
  );

  // ==========================
  // LEAVE REQUESTS
  // ==========================
  router.get('/leave-requests', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    let list = db.leaveRequests;
    const requestedFactoryId =
      typeof req.query.factoryId === 'string' && req.query.factoryId && req.query.factoryId !== 'all'
        ? req.query.factoryId
        : null;
    const requestedShiftId =
      typeof req.query.shiftId === 'string' && req.query.shiftId && req.query.shiftId !== 'all'
        ? req.query.shiftId
        : null;
    const requestedStatus =
      typeof req.query.status === 'string' && req.query.status && req.query.status !== 'all'
        ? req.query.status
        : null;
    const dateFrom =
      typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : null;
    const dateTo =
      typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : null;

    if (viewer.role === 'employee') {
      list = list.filter((l) => l.employeeId === viewer.employeeId);
    } else if (viewer.role === 'factory_manager' || viewer.role === 'supervisor') {
      const allowed = getAllowedFactoryIds(viewer) || [];
      const targetFacs = requestedFactoryId ? allowed.filter((id) => id === requestedFactoryId) : allowed;
      const empSet = new Set(
        db.assignments
          .filter(
            (a) =>
              a.status === 'active' &&
              targetFacs.includes(a.factoryId) &&
              (!requestedShiftId || a.shiftId === requestedShiftId),
          )
          .map((a) => a.employeeId),
      );
      list = list.filter((l) => empSet.has(l.employeeId));
    } else if (requestedFactoryId || requestedShiftId) {
      const empSet = new Set(
        db.assignments
          .filter(
            (a) =>
              a.status === 'active' &&
              (!requestedFactoryId || a.factoryId === requestedFactoryId) &&
              (!requestedShiftId || a.shiftId === requestedShiftId),
          )
          .map((a) => a.employeeId),
      );
      list = list.filter((l) => empSet.has(l.employeeId));
    }

    if (requestedStatus) {
      list = list.filter((l) => l.status === requestedStatus);
    }
    if (dateFrom) {
      list = list.filter((l) => l.endDate >= dateFrom);
    }
    if (dateTo) {
      list = list.filter((l) => l.startDate <= dateTo);
    }

    const enriched = list.map((l) => {
      const emp = db.employees.find((e) => e.id === l.employeeId);
      return {
        ...l,
        employeeName: emp ? `${emp.firstName} ${emp.lastName}` : '',
        employeeMatricule: emp?.matricule || '',
        leaveBalanceDays: emp?.leaveBalanceDays ?? 0,
      };
    });

    res.json({ data: enriched });
  });

  router.post('/leave-requests', requireAuth, (req: AuthenticatedRequest, res) => {
    const viewer = req.authUser!;
    const employeeId = viewer.role === 'employee' ? viewer.employeeId : req.body.employeeId;
    if (!employeeId) {
      res.status(422).json({ error: 'Employé non spécifié.' });
      return;
    }

    const startDate = String(req.body.startDate || '');
    const endDate = String(req.body.endDate || '');
    const daysCount = Math.max(1, Number(req.body.daysCount || 1));
    const reason = String(req.body.reason || '');
    const type = (req.body.type || 'Congé annuel') as LeaveRequest['type'];

    const db = getDb();
    const emp = db.employees.find((e) => e.id === employeeId);
    if (!emp) {
      res.status(404).json({ error: 'Employé introuvable.' });
      return;
    }

    const newReq: LeaveRequest = {
      id: `lr-${Date.now()}`,
      employeeId,
      type,
      startDate,
      endDate,
      daysCount,
      reason,
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      createdAt: new Date().toISOString(),
    };
    db.leaveRequests.unshift(newReq);
    saveDb();

    pushNotification({
      targetRoles: ['super_admin', 'hr_manager'],
      title: 'Nouvelle demande de congé',
      message: `${emp.firstName} ${emp.lastName} (${emp.matricule}) demande ${daysCount} jour(s) — ${type}.`,
      category: 'leave',
      linkTo: '/app/leaves',
    });

    res.status(201).json({ data: newReq });
  });

  router.patch(
    '/leave-requests/:id/review',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const lr = db.leaveRequests.find((l) => l.id === req.params.id);
      if (!lr) {
        res.status(404).json({ error: 'Demande introuvable.' });
        return;
      }
      const status = req.body.status === 'approved' ? 'approved' : 'rejected';
      if (lr.status === 'pending' && status === 'approved' && lr.type === 'Congé annuel') {
        const emp = db.employees.find((e) => e.id === lr.employeeId);
        if (emp) {
          emp.leaveBalanceDays = Math.max(0, emp.leaveBalanceDays - lr.daysCount);
        }
      }
      lr.status = status;
      lr.reviewedBy = req.authUser!.name;
      lr.reviewedAt = new Date().toISOString();
      saveDb();

      logActivity({
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: status === 'approved' ? 'CONGE_VALIDE' : 'CONGE_REFUSE',
        entityType: 'leave_request',
        entityId: lr.id,
        details: `Demande de congé ${lr.id} marquée ${status}.`,
      });

      res.json({ data: lr });
    },
  );

  // ==========================
  // EVALUATIONS & INCIDENTS
  // ==========================
  router.get('/evaluations', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const allowed = getAllowedFactoryIds(viewer);
    const requestedFactoryId =
      typeof req.query.factoryId === 'string' && req.query.factoryId && req.query.factoryId !== 'all'
        ? req.query.factoryId
        : null;
    const requestedShiftId =
      typeof req.query.shiftId === 'string' && req.query.shiftId && req.query.shiftId !== 'all'
        ? req.query.shiftId
        : null;
    const dateFrom =
      typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : null;
    const dateTo =
      typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : null;

    let list = db.evaluations;
    if (viewer.role === 'employee') {
      list = list.filter((ev) => ev.employeeId === viewer.employeeId);
    } else if (allowed !== null) {
      list = list.filter((ev) => allowed.includes(ev.factoryId));
    }
    if (requestedFactoryId) {
      list = list.filter((ev) => ev.factoryId === requestedFactoryId);
    }
    if (requestedShiftId) {
      const empInShift = new Set(
        db.assignments
          .filter((a) => a.status === 'active' && a.shiftId === requestedShiftId)
          .map((a) => a.employeeId),
      );
      list = list.filter((ev) => empInShift.has(ev.employeeId));
    }
    if (dateFrom) {
      list = list.filter((ev) => ev.createdAt.slice(0, 10) >= dateFrom);
    }
    if (dateTo) {
      list = list.filter((ev) => ev.createdAt.slice(0, 10) <= dateTo);
    }

    const enriched = list.map((ev) => {
      const emp = db.employees.find((e) => e.id === ev.employeeId);
      const fac = db.factories.find((f) => f.id === ev.factoryId);
      return {
        ...ev,
        employeeName: emp ? `${emp.firstName} ${emp.lastName}` : '',
        employeeMatricule: emp?.matricule || '',
        factoryName: fac?.name || '',
      };
    });
    res.json({ data: enriched });
  });

  router.post(
    '/evaluations',
    requireAuth,
    requireRoles('super_admin', 'hr_manager', 'supervisor', 'factory_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const viewer = req.authUser!;
      const { employeeId, factoryId, period, scores, comments } = req.body;
      if (!canAccessFactory(viewer, factoryId)) {
        res.status(403).json({ error: 'Accès refusé pour cette usine.' });
        return;
      }
      const avg =
        Math.round(
          ((Number(scores.quality) +
            Number(scores.productivity) +
            Number(scores.punctuality) +
            Number(scores.safety) +
            Number(scores.attitude)) /
            5) *
            10,
        ) / 10;

      const ev: Evaluation = {
        id: `ev-${Date.now()}`,
        employeeId,
        factoryId,
        evaluatorId: viewer.id,
        evaluatorName: viewer.name,
        period: period || '2026-12',
        scores,
        averageScore: avg,
        comments: String(comments || ''),
        createdAt: new Date().toISOString(),
      };
      db.evaluations.unshift(ev);
      saveDb();
      res.status(201).json({ data: ev });
    },
  );

  router.get('/incidents', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const allowed = getAllowedFactoryIds(viewer);
    const requestedFactoryId =
      typeof req.query.factoryId === 'string' && req.query.factoryId && req.query.factoryId !== 'all'
        ? req.query.factoryId
        : null;
    const requestedShiftId =
      typeof req.query.shiftId === 'string' && req.query.shiftId && req.query.shiftId !== 'all'
        ? req.query.shiftId
        : null;
    const requestedStatus =
      typeof req.query.status === 'string' && req.query.status && req.query.status !== 'all'
        ? req.query.status
        : null;
    const dateFrom =
      typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : null;
    const dateTo =
      typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : null;

    let list = db.incidents;
    if (viewer.role === 'employee') {
      list = list.filter((i) => i.employeeId === viewer.employeeId);
    } else if (allowed !== null) {
      list = list.filter((i) => allowed.includes(i.factoryId));
    }
    if (requestedFactoryId) {
      list = list.filter((i) => i.factoryId === requestedFactoryId);
    }
    if (requestedShiftId) {
      const empInShift = new Set(
        db.assignments
          .filter((a) => a.status === 'active' && a.shiftId === requestedShiftId)
          .map((a) => a.employeeId),
      );
      list = list.filter((i) => i.employeeId && empInShift.has(i.employeeId));
    }
    if (requestedStatus) {
      list = list.filter((i) => i.status === requestedStatus);
    }
    if (dateFrom) {
      list = list.filter((i) => i.occurredAt >= dateFrom);
    }
    if (dateTo) {
      list = list.filter((i) => i.occurredAt <= dateTo);
    }

    const enriched = list.map((inc) => {
      const emp = inc.employeeId ? db.employees.find((e) => e.id === inc.employeeId) : null;
      const fac = db.factories.find((f) => f.id === inc.factoryId);
      return {
        ...inc,
        employeeName: emp ? `${emp.firstName} ${emp.lastName}` : null,
        factoryName: fac?.name || '',
      };
    });
    res.json({ data: enriched });
  });

  router.post(
    '/incidents',
    requireAuth,
    requireRoles('super_admin', 'hr_manager', 'supervisor', 'factory_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const viewer = req.authUser!;
      if (!canAccessFactory(viewer, req.body.factoryId)) {
        res.status(403).json({ error: 'Accès usine non autorisé.' });
        return;
      }
      const inc: Incident = {
        id: `inc-${Date.now()}`,
        factoryId: req.body.factoryId,
        employeeId: req.body.employeeId || undefined,
        reportedById: viewer.id,
        reportedByName: viewer.name,
        type: req.body.type,
        severity: req.body.severity,
        title: String(req.body.title || ''),
        description: String(req.body.description || ''),
        occurredAt: req.body.occurredAt || new Date().toISOString().slice(0, 10),
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      db.incidents.unshift(inc);
      saveDb();
      pushNotification({
        targetRoles: ['super_admin', 'hr_manager'],
        title: `Incident signalé (${inc.severity})`,
        message: inc.title,
        category: 'incident',
        linkTo: '/app/incidents',
      });
      res.status(201).json({ data: inc });
    },
  );

  router.patch(
    '/incidents/:id',
    requireAuth,
    requireRoles('super_admin', 'hr_manager', 'supervisor'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const inc = db.incidents.find((i) => i.id === req.params.id);
      if (!inc) {
        res.status(404).json({ error: 'Incident introuvable' });
        return;
      }
      if (req.body.status) inc.status = req.body.status;
      if (req.body.resolutionNotes !== undefined) inc.resolutionNotes = req.body.resolutionNotes;
      saveDb();
      res.json({ data: inc });
    },
  );

  // ==========================
  // RECRUITMENT & STAFF REQUESTS
  // ==========================
  router.get(
    '/job-offers',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (_req, res) => {
      const db = getDb();
      res.json({ data: db.jobOffers });
    },
  );

  router.post(
    '/job-offers',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const offer: JobOffer = {
        id: `job-${Date.now()}`,
        title: String(req.body.title),
        positionId: String(req.body.positionId || 'pos-op-cnc'),
        city: String(req.body.city),
        sector: String(req.body.sector),
        contractType: req.body.contractType || 'CDI',
        salaryRange: String(req.body.salaryRange || 'À négocier'),
        positionsCount: Number(req.body.positionsCount || 1),
        description: String(req.body.description || ''),
        requirements: Array.isArray(req.body.requirements) ? req.body.requirements : [],
        published: req.body.published !== false,
        createdAt: new Date().toISOString(),
      };
      db.jobOffers.unshift(offer);
      saveDb();
      res.status(201).json({ data: offer });
    },
  );

  router.get(
    '/applications',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (_req, res) => {
      const db = getDb();
      res.json({ data: db.applications });
    },
  );

  router.patch(
    '/applications/:id/stage',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const app = db.applications.find((a) => a.id === req.params.id);
      if (!app) {
        res.status(404).json({ error: 'Candidature introuvable.' });
        return;
      }
      app.stage = req.body.stage;
      saveDb();
      res.json({ data: app });
    },
  );

  router.post(
    '/applications/:id/notes',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const app = db.applications.find((a) => a.id === req.params.id);
      if (!app) {
        res.status(404).json({ error: 'Candidature introuvable.' });
        return;
      }
      app.notes.push({
        id: `note-${Date.now()}`,
        authorName: req.authUser!.name,
        text: String(req.body.text || ''),
        createdAt: new Date().toISOString(),
      });
      saveDb();
      res.json({ data: app });
    },
  );

  router.post(
    '/applications/:id/convert-to-employee',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const app = db.applications.find((a) => a.id === req.params.id);
      if (!app) {
        res.status(404).json({ error: 'Candidature introuvable.' });
        return;
      }
      if (app.convertedEmployeeId) {
        const existing = db.employees.find((e) => e.id === app.convertedEmployeeId);
        res.json({ data: existing, alreadyConverted: true });
        return;
      }

      const nextNum = String(db.employees.length + 1).padStart(3, '0');
      const matricule = `AB-2026-${nextNum}`;
      const isQC = app.targetPosition.toLowerCase().includes('qualit');
      const positionId = req.body.positionId || (isQC ? 'pos-qc-dim' : 'pos-op-cnc');
      const pos = db.positions.find((p) => p.id === positionId);

      const newEmp: Employee = {
        id: `emp-${Date.now()}`,
        matricule,
        firstName: app.firstName,
        lastName: app.lastName,
        cin: app.cin,
        phone: app.phone,
        email: app.email,
        city: app.city,
        address: app.city,
        hireDate: new Date().toISOString().slice(0, 10),
        contractType: req.body.contractType || 'CDD',
        positionId,
        category: pos?.category || (isQC ? 'quality_controller' : 'operator'),
        skills: [app.targetPosition],
        machines: [],
        certifications: ['Intégration sécurité AutoBarrière'],
        status: 'available',
        leaveBalanceDays: db.settings.defaultLeaveDaysPerYear,
        documents: [
          {
            id: `doc-${Date.now()}`,
            type: 'Contrat',
            label: `Contrat embauche — ${matricule}`,
            fileName: app.cvFileName,
            uploadedAt: new Date().toISOString().slice(0, 10),
          },
        ],
        deletedAt: null,
        createdAt: new Date().toISOString(),
      };

      db.employees.unshift(newEmp);
      db.users.push({
        id: `user-${Date.now()}`,
        name: `${newEmp.firstName} ${newEmp.lastName}`,
        email: newEmp.email,
        passwordHash: hashPassword('AutoBarriere2026!'),
        role: 'employee',
        employeeId: newEmp.id,
        avatarInitials: `${newEmp.firstName[0]}${newEmp.lastName[0]}`.toUpperCase(),
        active: true,
        createdAt: new Date().toISOString(),
      });

      app.stage = 'accepted';
      app.convertedEmployeeId = newEmp.id;
      saveDb();

      logActivity({
        userId: req.authUser!.id,
        userName: req.authUser!.name,
        userRole: req.authUser!.role,
        action: 'CONVERSION_CANDIDAT_EMPLOYE',
        entityType: 'employee',
        entityId: newEmp.id,
        details: `Conversion du candidat ${app.firstName} ${app.lastName} en employé ${matricule}.`,
      });

      res.status(201).json({ data: newEmp, application: app });
    },
  );

  router.get('/staff-requests', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    let list = db.staffRequests;
    if (viewer.role === 'factory_manager') {
      list = list.filter((s) => s.factoryId === viewer.factoryId);
    } else if (viewer.role === 'supervisor') {
      const allowed = viewer.assignedFactoryIds || [];
      list = list.filter((s) => s.factoryId && allowed.includes(s.factoryId));
    } else if (viewer.role === 'employee') {
      list = [];
    }

    const requestedFactoryId =
      typeof req.query.factoryId === 'string' && req.query.factoryId !== 'all'
        ? req.query.factoryId
        : null;
    const requestedShiftId =
      typeof req.query.shiftId === 'string' && req.query.shiftId && req.query.shiftId !== 'all'
        ? req.query.shiftId
        : null;
    const dateFrom =
      typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : null;
    const dateTo =
      typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : null;

    if (requestedFactoryId) {
      if (!canAccessFactory(viewer, requestedFactoryId)) {
        res.status(403).json({ error: 'Accès usine non autorisé.' });
        return;
      }
      list = list.filter((s) => s.factoryId === requestedFactoryId);
    }
    if (requestedShiftId) {
      list = list.filter((s) => {
        const pref = s.shiftPreference.toLowerCase();
        if (pref.includes('3x8')) return true;
        if (requestedShiftId === 'shift-matin') return pref.includes('matin') || pref.includes('2x8');
        if (requestedShiftId === 'shift-aprem') {
          return pref.includes('après') || pref.includes('aprem') || pref.includes('2x8');
        }
        if (requestedShiftId === 'shift-nuit') return pref.includes('nuit');
        return true;
      });
    }
    if (dateFrom) {
      list = list.filter((s) => s.startDate >= dateFrom);
    }
    if (dateTo) {
      list = list.filter((s) => s.startDate <= dateTo);
    }

    res.json({ data: list });
  });

  router.post(
    '/staff-requests',
    requireAuth,
    requireRoles('super_admin', 'hr_manager', 'factory_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const viewer = req.authUser!;
      const factoryId = viewer.role === 'factory_manager' ? viewer.factoryId! : req.body.factoryId || null;
      const fac = factoryId ? db.factories.find((f) => f.id === factoryId) : null;
      const pos = db.positions.find((p) => p.id === req.body.positionId);

      const sr: StaffRequest = {
        id: `sr-${Date.now()}`,
        factoryId,
        companyName: fac?.name || String(req.body.companyName || ''),
        contactName: viewer.name,
        contactEmail: viewer.email,
        contactPhone: fac?.contactPhone || '',
        city: fac?.city || String(req.body.city || ''),
        positionId: req.body.positionId,
        positionTitle: pos?.title || 'Opérateur',
        profilesCount: Number(req.body.profilesCount || 1),
        startDate: req.body.startDate,
        durationMonths: Number(req.body.durationMonths || 6),
        shiftPreference: String(req.body.shiftPreference || 'Matin'),
        notes: String(req.body.notes || ''),
        status: 'pending',
        linkedAssignmentIds: [],
        createdAt: new Date().toISOString(),
      };
      db.staffRequests.unshift(sr);
      saveDb();

      pushNotification({
        targetRoles: ['super_admin', 'hr_manager'],
        title: `Nouvelle demande interne (${sr.profilesCount} profils)`,
        message: `${sr.companyName} demande ${sr.profilesCount}× ${sr.positionTitle}.`,
        category: 'staff_request',
        linkTo: '/app/staff-requests',
      });
      res.status(201).json({ data: sr });
    },
  );

  router.patch(
    '/staff-requests/:id',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const sr = db.staffRequests.find((s) => s.id === req.params.id);
      if (!sr) {
        res.status(404).json({ error: 'Demande introuvable.' });
        return;
      }
      if (req.body.status) sr.status = req.body.status;
      saveDb();
      res.json({ data: sr });
    },
  );

  // ==========================
  // BILLING / TIMESHEETS SUMMARY
  // ==========================
  router.get(
    '/billing/summary',
    requireAuth,
    requireRoles('super_admin', 'hr_manager', 'factory_manager'),
    (req: AuthenticatedRequest, res) => {
      const db = getDb();
      const viewer = req.authUser!;
      const allowed = getAllowedFactoryIds(viewer);
      const month =
        typeof req.query.month === 'string' && req.query.month
          ? req.query.month
          : '2026-12';
      const targetFactoryId =
        typeof req.query.factoryId === 'string' ? req.query.factoryId : 'all';
      const targetShiftId =
        typeof req.query.shiftId === 'string' && req.query.shiftId && req.query.shiftId !== 'all'
          ? req.query.shiftId
          : null;
      const dateFrom =
        typeof req.query.dateFrom === 'string' && req.query.dateFrom ? req.query.dateFrom : null;
      const dateTo =
        typeof req.query.dateTo === 'string' && req.query.dateTo ? req.query.dateTo : null;

      const factories = db.factories.filter(
        (f) =>
          !f.deletedAt &&
          (allowed === null || allowed.includes(f.id)) &&
          (targetFactoryId === 'all' || f.id === targetFactoryId),
      );

      const summaries = factories.map((fac) => {
        const facAtts = db.attendances.filter((a) => {
          if (a.factoryId !== fac.id) return false;
          if (targetShiftId && a.shiftId !== targetShiftId) return false;
          if (dateFrom || dateTo) {
            return (!dateFrom || a.date >= dateFrom) && (!dateTo || a.date <= dateTo);
          }
          return a.date.startsWith(month);
        });

        const byEmployee = new Map<
          string,
          {
            employeeId: string;
            matricule: string;
            employeeName: string;
            positionTitle: string;
            positionId: string;
            daysPresent: number;
            normalHours: number;
            overtimeHours: number;
            hourlyRateMad: number;
            overtimeMultiplier: number;
            totalMad: number;
          }
        >();

        for (const att of facAtts) {
          const emp = db.employees.find((e) => e.id === att.employeeId);
          if (!emp) continue;
          const asg = db.assignments.find(
            (a) => a.employeeId === emp.id && a.factoryId === fac.id,
          );
          const positionId = asg?.positionId || emp.positionId;
          const pos = db.positions.find((p) => p.id === positionId);
          const rateCfg = fac.positionRates.find((r) => r.positionId === positionId) || {
            hourlyRateMad: 42,
            overtimeMultiplier: 1.25,
          };

          const existing = byEmployee.get(emp.id) || {
            employeeId: emp.id,
            matricule: emp.matricule,
            employeeName: `${emp.firstName} ${emp.lastName}`,
            positionTitle: pos?.title || 'Opérateur',
            positionId,
            daysPresent: 0,
            normalHours: 0,
            overtimeHours: 0,
            hourlyRateMad: rateCfg.hourlyRateMad,
            overtimeMultiplier: rateCfg.overtimeMultiplier,
            totalMad: 0,
          };

          if (att.status === 'present' || att.status === 'late') {
            existing.daysPresent += 1;
          }
          existing.normalHours += att.normalHours;
          existing.overtimeHours += att.overtimeHours;
          existing.totalMad =
            Math.round(
              (existing.normalHours * existing.hourlyRateMad +
                existing.overtimeHours * existing.hourlyRateMad * existing.overtimeMultiplier) *
                100,
            ) / 100;

          byEmployee.set(emp.id, existing);
        }

        const lines = Array.from(byEmployee.values()).sort((a, b) =>
          a.matricule.localeCompare(b.matricule),
        );
        const totalNormalHours = lines.reduce((s, l) => s + l.normalHours, 0);
        const totalOvertimeHours = lines.reduce((s, l) => s + l.overtimeHours, 0);
        const totalAmountMad =
          Math.round(lines.reduce((s, l) => s + l.totalMad, 0) * 100) / 100;

        return {
          factoryId: fac.id,
          factoryName: fac.name,
          ice: fac.ice,
          city: fac.city,
          contractRef: fac.contractRef,
          month,
          headcount: lines.length,
          totalNormalHours,
          totalOvertimeHours,
          totalAmountMad,
          lines,
        };
      });

      res.json({ data: summaries, month });
    },
  );

  // ==========================
  // NOTIFICATIONS, LOGS, USERS, SETTINGS, CMS
  // ==========================
  router.get('/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const list = db.notifications
      .filter(
        (n) =>
          n.targetRoles.includes(viewer.role) ||
          n.targetUserId === viewer.id,
      )
      .map((n) => ({
        ...n,
        read: n.readByUserIds.includes(viewer.id),
      }));
    res.json({ data: list });
  });

  router.post('/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const notif = db.notifications.find((n) => n.id === req.params.id);
    if (notif && !notif.readByUserIds.includes(req.authUser!.id)) {
      notif.readByUserIds.push(req.authUser!.id);
      saveDb();
    }
    res.json({ ok: true });
  });

  router.get(
    '/activity-logs',
    requireAuth,
    requireRoles('super_admin', 'hr_manager'),
    (_req, res) => {
      const db = getDb();
      res.json({ data: db.activityLogs.slice(0, 150) });
    },
  );

  router.get('/users', requireAuth, requireRoles('super_admin'), (_req, res) => {
    const db = getDb();
    res.json({ data: db.users.filter((u) => u.role !== 'employee').map(toSafeUser) });
  });

  router.post('/users', requireAuth, requireRoles('super_admin'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const { name, email, role, factoryId, assignedFactoryIds, password } = req.body;
    if (!name || !email || !role) {
      res.status(422).json({ error: 'Champs requis manquants.' });
      return;
    }
    const initials = String(name)
      .split(' ')
      .map((p) => p[0])
      .join('')
      .slice(0, 2)
      .toUpperCase();
    const newUser: User = {
      id: `user-${Date.now()}`,
      name,
      email,
      passwordHash: hashPassword(password || 'AutoBarriere2026!'),
      role,
      factoryId: role === 'factory_manager' ? factoryId : undefined,
      assignedFactoryIds: role === 'supervisor' ? assignedFactoryIds : undefined,
      avatarInitials: initials,
      active: true,
      createdAt: new Date().toISOString(),
    };
    db.users.unshift(newUser);
    saveDb();
    res.status(201).json({ data: toSafeUser(newUser) });
  });

  router.put('/settings', requireAuth, requireRoles('super_admin'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    db.settings = { ...db.settings, ...req.body };
    saveDb();
    logActivity({
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      action: 'PARAMETRES_MODIFIES',
      entityType: 'settings',
      entityId: 'company',
      details: 'Mise à jour des paramètres généraux de la plateforme.',
    });
    res.json({ data: db.settings });
  });

  router.put('/cms/:slug', requireAuth, requireRoles('super_admin', 'hr_manager'), (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const page = db.cmsPages.find((p) => p.slug === req.params.slug);
    if (!page) {
      res.status(404).json({ error: 'Page CMS introuvable.' });
      return;
    }
    Object.assign(page, req.body, { updatedAt: new Date().toISOString() });
    saveDb();
    logActivity({
      userId: req.authUser!.id,
      userName: req.authUser!.name,
      userRole: req.authUser!.role,
      action: 'CMS_MIS_A_JOUR',
      entityType: 'cms_page',
      entityId: page.slug,
      details: `Modification du contenu public (${page.slug}).`,
    });
    res.json({ data: page });
  });

  // ==========================
  // FOR-INS-004 TRACEABILITY / BARCODE INSPECTION SHEETS
  // ==========================
  router.get('/inspections', requireAuth, (req: AuthenticatedRequest, res) => {
    const db = getDb();
    const viewer = req.authUser!;
    const allowed = getAllowedFactoryIds(viewer);
    let list = Array.isArray(db.inspectionSheets) ? db.inspectionSheets : [];

    if (viewer.role === 'employee') {
      list = list.filter(
        (s) =>
          s.createdByUserId === viewer.id ||
          s.rows.some((r) => r.inspectorName === viewer.name),
      );
    } else if (allowed !== null) {
      list = list.filter((s) => !s.factoryId || allowed.includes(s.factoryId));
    }

    const { factoryId, shift, dateFrom, dateTo } = req.query;
    if (factoryId && typeof factoryId === 'string' && factoryId !== 'all') {
      list = list.filter((s) => s.factoryId === factoryId);
    }
    if (shift && typeof shift === 'string' && shift !== 'all') {
      list = list.filter((s) => s.shift === shift);
    }
    if (typeof dateFrom === 'string' && dateFrom) {
      list = list.filter((s) => s.date >= dateFrom);
    }
    if (typeof dateTo === 'string' && dateTo) {
      list = list.filter((s) => s.date <= dateTo);
    }

    const sorted = [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    res.json({ data: sorted });
  });

  const upsertInspectionSheet = (req: AuthenticatedRequest, res: express.Response) => {
    const db = getDb();
    if (!Array.isArray(db.inspectionSheets)) {
      db.inspectionSheets = [];
    }
    const viewer = req.authUser!;
    const body = req.body as Partial<InspectionSheet>;
    const targetId = req.params.id || body.id || `insp-${Date.now()}`;

    if (body.factoryId && viewer.role !== 'employee' && !canAccessFactory(viewer, body.factoryId)) {
      res.status(403).json({ error: 'Accès refusé pour cette usine.' });
      return;
    }

    const now = new Date().toISOString();
    const rows = Array.isArray(body.rows)
      ? body.rows.map((r, idx) => ({
          id: r.id || `row-${Date.now()}-${idx}`,
          lineNumber: Number(r.lineNumber || idx + 1),
          inspectorName: String(r.inspectorName || viewer.name),
          inspectorMatricule: String(r.inspectorMatricule || ''),
          lotDate: String(r.lotDate || body.date || now.slice(0, 10)),
          traceabilityNumber: String(r.traceabilityNumber || ''),
          productRef: String(r.productRef || ''),
          productDesignation: String(r.productDesignation || ''),
          supplierRef: r.supplierRef ? String(r.supplierRef) : undefined,
          confirmationNumber: r.confirmationNumber ? String(r.confirmationNumber) : undefined,
          manufacturingOrder: r.manufacturingOrder ? String(r.manufacturingOrder) : undefined,
          qtySorted: Math.max(0, Number(r.qtySorted || 0)),
          qtyOk: Math.max(0, Number(r.qtyOk || 0)),
          qtyNok: Math.max(0, Number(r.qtyNok || 0)),
          comments: String(r.comments || ''),
          scannedBarcodes: Array.isArray(r.scannedBarcodes) ? r.scannedBarcodes.map(String) : undefined,
          scannedAt: String(r.scannedAt || now),
        }))
      : [];

    const existing = db.inspectionSheets.find((s) => s.id === targetId);
    const saved: InspectionSheet = {
      id: targetId,
      documentCode: 'FOR-INS-004',
      date: String(body.date || existing?.date || now.slice(0, 10)),
      shift: body.shift === 'AM' || body.shift === 'N' ? body.shift : 'M',
      factoryId: String(body.factoryId ?? existing?.factoryId ?? ''),
      clientMission: String(body.clientMission ?? existing?.clientMission ?? ''),
      productReference: String(body.productReference ?? existing?.productReference ?? ''),
      rows,
      createdByUserId: existing?.createdByUserId || viewer.id,
      createdByName: existing?.createdByName || viewer.name,
      status: body.status === 'validated' ? 'validated' : 'draft',
      syncedAt: now,
      createdAt: existing?.createdAt || body.createdAt || now,
      updatedAt: now,
    };

    if (existing) {
      Object.assign(existing, saved);
    } else {
      db.inspectionSheets.unshift(saved);
    }

    saveDb();
    logActivity({
      userId: viewer.id,
      userName: viewer.name,
      userRole: viewer.role,
      action: 'CONTROLE_TRACABILITE',
      entityType: 'inspection_sheet',
      entityId: saved.id,
      details: `Fiche FOR-INS-004 (${saved.date} · Shift ${saved.shift}) — ${saved.rows.length} ligne(s), ${saved.clientMission || 'Mission terrain'}.`,
    });

    res.json({ data: saved });
  };

  router.post('/inspections', requireAuth, upsertInspectionSheet);
  router.put('/inspections/:id', requireAuth, upsertInspectionSheet);

  return router;
}
