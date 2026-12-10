import crypto from 'crypto';
import type {
  ActivityLog,
  AppNotification,
  Application,
  Assignment,
  Attendance,
  CmsPage,
  DatabaseSchema,
  Employee,
  Evaluation,
  Factory,
  Incident,
  JobOffer,
  LeaveRequest,
  Partner,
  Position,
  ProductionLine,
  Shift,
  StaffRequest,
  Testimonial,
  User,
} from '../src/shared/types.ts';

export function hashPassword(password: string): string {
  const salt = 'ab_morocco_2026_salt';
  return crypto.scryptSync(password, salt, 32).toString('hex');
}

function isoDateOffset(daysOffset: number): string {
  const d = new Date('2026-12-09T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + daysOffset);
  return d.toISOString().slice(0, 10);
}

const FIRST_NAMES = [
  'Youssef', 'Fatima', 'Amine', 'Khadija', 'Mehdi', 'Salma', 'Hamza', 'Nadia',
  'Omar', 'Zineb', 'Rachid', 'Imane', 'Karim', 'Sanaa', 'Ayoub', 'Hajar',
  'Tariq', 'Meryem', 'Badr', 'Soukaina', 'Anas', 'Chaimae', 'Ilyas', 'Hasnae',
  'Nabil', 'Wiam', 'Zakaria', 'Loubna', 'Reda', 'Ikram', 'Adil', 'Malak',
  'Hicham', 'Nawal', 'Soufiane', 'Oumaima', 'Taha', 'Rania', 'Mustapha', 'Hind',
];

const LAST_NAMES = [
  'El Amrani', 'Bennani', 'Chraibi', 'Tazi', 'Idrissi', 'Alami', 'Berrada', 'Fassi',
  'Kadiri', 'Mansouri', 'Benjelloun', 'Skalli', 'Filali', 'Kettani', 'Lahlou', 'Sefrioui',
  'Zouiten', 'Ouazzani', 'Tahiri', 'Belhaj', 'Mekouar', 'Chaoui', 'Rahmani', 'Ghazali',
  'Sabiri', 'Bouazza', 'El Malki', 'Bekkali', 'Azzouzi', 'Haddad', 'Jazouli', 'Kabbaj',
];

const OPERATOR_SKILLS = [
  'Conduite presse à injection',
  'Usinage CNC 3/5 axes',
  'Assemblage faisceaux automobiles',
  'Sertissage automatisé Komax',
  'Embouteillage & conditionnement',
  'Soudure par points',
  'Montage sous-ensembles',
  'Maintenance 1er niveau',
];

const QC_SKILLS = [
  'Contrôle dimensionnel pied à coulisse',
  'Contrôle visuel AQL 1.0',
  'Test électrique continuité faisceaux',
  'Lecture plans techniques ISO',
  'Contrôle tridimensionnel MMT',
  'Rédaction fiches non-conformité',
];

const MACHINES_LIST = [
  'CNC DMG Mori NHX 4000',
  'Presse Engel Victory 300T',
  'Komax Alpha 488',
  'Banc test électrique TSK',
  'Robot soudure ABB IRB',
  'Ligne assemblage Bosch',
  'Machine injection KraussMaffei',
  'Projecteur de profil Mitutoyo',
];

export function createSeedDatabase(): DatabaseSchema {
  const defaultPwdHash = hashPassword('AutoBarriere2026!');

  const positions: Position[] = [
    {
      id: 'pos-op-cnc',
      code: 'OP-CNC',
      title: 'Opérateur Machine CNC',
      category: 'operator',
      description: 'Pilotage et alimentation de centres d’usinage CNC, contrôle premier niveau et respect des cadences.',
    },
    {
      id: 'pos-op-inj',
      code: 'OP-INJ',
      title: 'Opérateur Plasturgie / Injection',
      category: 'operator',
      description: 'Conduite de presses à injection plastique, ébavurage et conditionnement selon gammes.',
    },
    {
      id: 'pos-op-cab',
      code: 'OP-CAB',
      title: 'Opérateur Câblage Automobile',
      category: 'operator',
      description: 'Coupe, sertissage et assemblage de faisceaux électriques automobiles sur chaîne.',
    },
    {
      id: 'pos-qc-dim',
      code: 'CQ-DIM',
      title: 'Contrôleur Qualité Dimensionnel',
      category: 'quality_controller',
      description: 'Vérification métrologique des pièces produites, prélèvements AQL et libération de lots.',
    },
    {
      id: 'pos-qc-vis',
      code: 'CQ-VIS',
      title: 'Contrôleur Qualité Finale & Faisceaux',
      category: 'quality_controller',
      description: 'Contrôle final aspect/fonctionnel, gestion des bacs rouges et reporting qualité.',
    },
  ];

  const shifts: Shift[] = [
    { id: 'shift-matin', code: 'MATIN', name: 'Équipe Matin (Shift A)', startTime: '06:00', endTime: '14:00', breakMinutes: 30 },
    { id: 'shift-aprem', code: 'APRES_MIDI', name: 'Équipe Après-midi (Shift B)', startTime: '14:00', endTime: '22:00', breakMinutes: 30 },
    { id: 'shift-nuit', code: 'NUIT', name: 'Équipe Nuit (Shift C)', startTime: '22:00', endTime: '06:00', breakMinutes: 30 },
  ];

  const factories: Factory[] = [
    {
      id: 'fac-tfz',
      name: 'Maghreb Automotive Assemblies SARL',
      ice: '001847293000041',
      sector: 'Automobile & Équipementiers',
      city: 'Tanger Free Zone',
      address: 'Lot 48, Zone Franche d’Exportation, Tanger',
      coordinates: { lat: 35.7248, lng: -5.9082 },
      contactName: 'Karim Tazi',
      contactPhone: '+212 539 39 48 10',
      contactEmail: 'usine.tfz@client.ma',
      contractStart: '2025-01-01',
      contractEnd: '2027-12-31',
      contractRef: 'CTR-AB-2025-TFZ',
      status: 'active',
      positionRates: [
        { positionId: 'pos-op-cnc', hourlyRateMad: 46, overtimeMultiplier: 1.25 },
        { positionId: 'pos-op-inj', hourlyRateMad: 42, overtimeMultiplier: 1.25 },
        { positionId: 'pos-op-cab', hourlyRateMad: 40, overtimeMultiplier: 1.25 },
        { positionId: 'pos-qc-dim', hourlyRateMad: 54, overtimeMultiplier: 1.25 },
        { positionId: 'pos-qc-vis', hourlyRateMad: 50, overtimeMultiplier: 1.25 },
      ],
      deletedAt: null,
      createdAt: '2025-01-01T08:00:00Z',
    },
    {
      id: 'fac-kenitra',
      name: 'Atlas Câblage & Faisceaux SA',
      ice: '002394810000088',
      sector: 'Câblage Automobile',
      city: 'Kénitra',
      address: 'Atlantic Free Zone, Parcelle 12B, Kénitra',
      coordinates: { lat: 34.3422, lng: -6.4892 },
      contactName: 'Nadia El Fassi',
      contactPhone: '+212 537 82 14 90',
      contactEmail: 'usine.kenitra@client.ma',
      contractStart: '2025-03-01',
      contractEnd: '2027-02-28',
      contractRef: 'CTR-AB-2025-KEN',
      status: 'active',
      positionRates: [
        { positionId: 'pos-op-cab', hourlyRateMad: 39, overtimeMultiplier: 1.25 },
        { positionId: 'pos-qc-vis', hourlyRateMad: 49, overtimeMultiplier: 1.25 },
        { positionId: 'pos-qc-dim', hourlyRateMad: 52, overtimeMultiplier: 1.25 },
      ],
      deletedAt: null,
      createdAt: '2025-03-01T08:00:00Z',
    },
    {
      id: 'fac-casa',
      name: 'Plasturgie Industrielle du Maroc',
      ice: '001552904000019',
      sector: 'Plasturgie Technique',
      city: 'Casablanca',
      address: 'Boulevard Ahl Loghlam, Zone Industrielle Ain Sebaa, Casablanca',
      coordinates: { lat: 33.6085, lng: -7.5194 },
      contactName: 'Rachid Berrada',
      contactPhone: '+212 522 35 61 20',
      contactEmail: 'usine.casa@client.ma',
      contractStart: '2025-06-01',
      contractEnd: '2027-05-31',
      contractRef: 'CTR-AB-2025-CAS',
      status: 'active',
      positionRates: [
        { positionId: 'pos-op-inj', hourlyRateMad: 43, overtimeMultiplier: 1.25 },
        { positionId: 'pos-qc-dim', hourlyRateMad: 53, overtimeMultiplier: 1.25 },
        { positionId: 'pos-qc-vis', hourlyRateMad: 48, overtimeMultiplier: 1.25 },
      ],
      deletedAt: null,
      createdAt: '2025-06-01T08:00:00Z',
    },
    {
      id: 'fac-tmed',
      name: 'Mécanique Précision Détroit',
      ice: '002778124000053',
      sector: 'Métallurgie & Usinage CNC',
      city: 'Tanger Med',
      address: 'Tanger Automotive City, Îlot 7, Jouamaa',
      coordinates: { lat: 35.7011, lng: -5.6624 },
      contactName: 'Samir Benjelloun',
      contactPhone: '+212 539 94 22 05',
      contactEmail: 'usine.tangermed@client.ma',
      contractStart: '2026-01-15',
      contractEnd: '2028-01-14',
      contractRef: 'CTR-AB-2026-TMD',
      status: 'active',
      positionRates: [
        { positionId: 'pos-op-cnc', hourlyRateMad: 48, overtimeMultiplier: 1.25 },
        { positionId: 'pos-qc-dim', hourlyRateMad: 56, overtimeMultiplier: 1.25 },
      ],
      deletedAt: null,
      createdAt: '2026-01-15T08:00:00Z',
    },
  ];

  const productionLines: ProductionLine[] = [
    { id: 'line-tfz-1', factoryId: 'fac-tfz', name: 'Ligne Assemblage L1', code: 'TFZ-L1', sector: 'Automobile', quotaMorning: 8, quotaAfternoon: 8, quotaNight: 5 },
    { id: 'line-tfz-2', factoryId: 'fac-tfz', name: 'Cellule Usinage L2', code: 'TFZ-L2', sector: 'Automobile', quotaMorning: 6, quotaAfternoon: 5, quotaNight: 4 },
    { id: 'line-ken-1', factoryId: 'fac-kenitra', name: 'Chaîne Faisceaux C1', code: 'KEN-C1', sector: 'Câblage', quotaMorning: 8, quotaAfternoon: 8, quotaNight: 4 },
    { id: 'line-ken-2', factoryId: 'fac-kenitra', name: 'Bancs Contrôle Qualité C2', code: 'KEN-C2', sector: 'Câblage', quotaMorning: 5, quotaAfternoon: 4, quotaNight: 2 },
    { id: 'line-cas-1', factoryId: 'fac-casa', name: 'Ilot Presses Injection P1', code: 'CAS-P1', sector: 'Plasturgie', quotaMorning: 6, quotaAfternoon: 6, quotaNight: 4 },
    { id: 'line-cas-2', factoryId: 'fac-casa', name: 'Zone Finition & Contrôle P2', code: 'CAS-P2', sector: 'Plasturgie', quotaMorning: 4, quotaAfternoon: 3, quotaNight: 2 },
    { id: 'line-tmd-1', factoryId: 'fac-tmed', name: 'Hall CNC Précision M1', code: 'TMD-M1', sector: 'Métallurgie', quotaMorning: 6, quotaAfternoon: 5, quotaNight: 3 },
    { id: 'line-tmd-2', factoryId: 'fac-tmed', name: 'Laboratoire Métrologie M2', code: 'TMD-M2', sector: 'Métallurgie', quotaMorning: 3, quotaAfternoon: 3, quotaNight: 1 },
  ];

  const employees: Employee[] = [];
  const employeeUsers: User[] = [];
  const assignments: Assignment[] = [];

  // Create 80 employees: 60 operators (indices 0..59) + 20 quality controllers (indices 60..79)
  const cities = ['Tanger', 'Kénitra', 'Casablanca', 'Tétouan'];
  const contracts: Array<'CDI' | 'CDD' | 'Intérim' | 'ANAPEC'> = ['CDI', 'CDD', 'Intérim', 'ANAPEC'];

  for (let i = 0; i < 80; i++) {
    const num = String(i + 1).padStart(3, '0');
    const isQC = i >= 60;
    const firstName = FIRST_NAMES[i % FIRST_NAMES.length];
    const lastName = LAST_NAMES[(i * 3) % LAST_NAMES.length];
    const city = cities[i % cities.length];
    const contractType = contracts[i % contracts.length];

    let positionId = 'pos-op-cnc';
    if (isQC) {
      positionId = i % 2 === 0 ? 'pos-qc-dim' : 'pos-qc-vis';
    } else {
      const mod = i % 3;
      positionId = mod === 0 ? 'pos-op-cnc' : mod === 1 ? 'pos-op-cab' : 'pos-op-inj';
    }

    // First 72 employees are on active missions across the 4 factories; last 8 are available
    const isAssigned = i < 72;
    const status = isAssigned ? 'on_mission' : i < 78 ? 'available' : 'active';

    // Give 6 employees an expiring document within 30 days to surface real compliance alerts
    const docExpiry =
      i < 6
        ? isoDateOffset(8 + i * 3)
        : isoDateOffset(180 + (i % 6) * 45);

    const empId = `emp-${num}`;
    const matricule = `AB-2026-${num}`;
    const email = `emp${num}@autobarriere.ma`;

    employees.push({
      id: empId,
      matricule,
      firstName,
      lastName,
      cin: `${isQC ? 'KB' : 'GM'}${104200 + i * 13}`,
      phone: `+212 6${String(61 + (i % 35)).padStart(2, '0')} ${String(10 + (i % 89)).padStart(2, '0')} ${String(20 + (i % 79)).padStart(2, '0')} ${String(30 + (i % 69)).padStart(2, '0')}`,
      email,
      city,
      address: `Quartier Industriel Lot ${12 + i}, ${city}`,
      hireDate: isoDateOffset(-(90 + (i % 240))),
      contractType,
      positionId,
      category: isQC ? 'quality_controller' : 'operator',
      skills: isQC
        ? [QC_SKILLS[i % QC_SKILLS.length], QC_SKILLS[(i + 2) % QC_SKILLS.length]]
        : [OPERATOR_SKILLS[i % OPERATOR_SKILLS.length], OPERATOR_SKILLS[(i + 3) % OPERATOR_SKILLS.length]],
      machines: [MACHINES_LIST[i % MACHINES_LIST.length], MACHINES_LIST[(i + 1) % MACHINES_LIST.length]],
      certifications: isQC
        ? ['ISO 9001 Sensibilisation', 'Habilitation Contrôle AQL']
        : ['Sécurité Machine & EPI', 'Gestes & Postures'],
      status,
      leaveBalanceDays: 14 + (i % 8),
      documents: [
        {
          id: `doc-${empId}-1`,
          type: 'Contrat',
          label: `Contrat ${contractType} — ${matricule}`,
          fileName: `contrat_${matricule.toLowerCase()}.pdf`,
          expiresAt: contractType === 'CDD' ? docExpiry : undefined,
          uploadedAt: isoDateOffset(-90),
        },
        {
          id: `doc-${empId}-2`,
          type: 'Aptitude Médicale',
          label: 'Visite médicale d’aptitude poste industriel',
          fileName: `aptitude_${matricule.toLowerCase()}.pdf`,
          expiresAt: docExpiry,
          uploadedAt: isoDateOffset(-120),
        },
      ],
      deletedAt: null,
      createdAt: '2026-01-10T09:00:00Z',
    });

    employeeUsers.push({
      id: `user-emp-${num}`,
      name: `${firstName} ${lastName}`,
      email,
      passwordHash: defaultPwdHash,
      role: 'employee',
      employeeId: empId,
      avatarInitials: `${firstName[0]}${lastName[0]}`.toUpperCase(),
      active: true,
      createdAt: '2026-01-10T09:00:00Z',
    });

    if (isAssigned) {
      const factoryIdx = i % 4;
      const factory = factories[factoryIdx];
      const factoryLines = productionLines.filter((l) => l.factoryId === factory.id);
      const line = isQC && factoryLines.length > 1 ? factoryLines[1] : factoryLines[0];
      const shift = shifts[i % shifts.length];

      // Ensure position matches factory rates if possible
      const compatibleRate = factory.positionRates.find((r) => r.positionId === positionId);
      const assignedPositionId = compatibleRate
        ? positionId
        : factory.positionRates[0].positionId;

      assignments.push({
        id: `asg-${num}`,
        employeeId: empId,
        factoryId: factory.id,
        productionLineId: line.id,
        positionId: assignedPositionId,
        shiftId: shift.id,
        startDate: isoDateOffset(-45),
        endDate: isoDateOffset(90),
        status: 'active',
        notes: 'Affectation standard équipe de production',
        createdAt: '2026-10-15T08:00:00Z',
      });
    }
  }

  // Generate 30 days of attendances for the 72 assigned employees
  const attendances: Attendance[] = [];
  let attCounter = 1;
  for (let dayOffset = -29; dayOffset <= 0; dayOffset++) {
    const dateStr = isoDateOffset(dayOffset);
    const dObj = new Date(`${dateStr}T12:00:00Z`);
    const dayOfWeek = dObj.getUTCDay();
    if (dayOfWeek === 0) continue; // Sunday rest day

    for (let idx = 0; idx < assignments.length; idx++) {
      const asg = assignments[idx];
      const hash = (idx * 17 + Math.abs(dayOffset) * 31) % 100;
      let status: Attendance['status'] = 'present';
      let normalHours = 8;
      let overtimeHours = 0;
      let checkIn: string | null = '06:00';
      let checkOut: string | null = '14:00';

      if (asg.shiftId === 'shift-aprem') {
        checkIn = '14:00';
        checkOut = '22:00';
      } else if (asg.shiftId === 'shift-nuit') {
        checkIn = '22:00';
        checkOut = '06:00';
      }

      if (hash < 4) {
        status = 'absent';
        normalHours = 0;
        checkIn = null;
        checkOut = null;
      } else if (hash < 7) {
        status = 'justified';
        normalHours = 0;
        checkIn = null;
        checkOut = null;
      } else if (hash < 13) {
        status = 'late';
        normalHours = 7.5;
      } else if (hash > 82) {
        overtimeHours = 2;
      }

      attendances.push({
        id: `att-${attCounter++}`,
        employeeId: asg.employeeId,
        factoryId: asg.factoryId,
        shiftId: asg.shiftId,
        date: dateStr,
        status,
        checkIn,
        checkOut,
        normalHours,
        overtimeHours,
        validatedBy: dayOffset < -2 ? 'user-sup-1' : null,
        validatedAt: dayOffset < -2 ? `${dateStr}T18:00:00Z` : null,
      });
    }
  }

  const users: User[] = [
    {
      id: 'user-admin-1',
      name: 'Hassan Benali',
      email: 'admin@autobarriere.ma',
      passwordHash: defaultPwdHash,
      role: 'super_admin',
      avatarInitials: 'HB',
      active: true,
      createdAt: '2025-01-01T08:00:00Z',
    },
    {
      id: 'user-rh-1',
      name: 'Salma El Ouazzani',
      email: 'rh1@autobarriere.ma',
      passwordHash: defaultPwdHash,
      role: 'hr_manager',
      avatarInitials: 'SO',
      active: true,
      createdAt: '2025-01-05T08:00:00Z',
    },
    {
      id: 'user-rh-2',
      name: 'Yassine Chraibi',
      email: 'rh2@autobarriere.ma',
      passwordHash: defaultPwdHash,
      role: 'hr_manager',
      avatarInitials: 'YC',
      active: true,
      createdAt: '2025-02-10T08:00:00Z',
    },
    {
      id: 'user-sup-1',
      name: 'Mohamed Idrissi',
      email: 'sup.tanger@autobarriere.ma',
      passwordHash: defaultPwdHash,
      role: 'supervisor',
      assignedFactoryIds: ['fac-tfz', 'fac-tmed'],
      avatarInitials: 'MI',
      active: true,
      createdAt: '2025-02-01T08:00:00Z',
    },
    {
      id: 'user-sup-2',
      name: 'Abdellah Mansouri',
      email: 'sup.kenitra@autobarriere.ma',
      passwordHash: defaultPwdHash,
      role: 'supervisor',
      assignedFactoryIds: ['fac-kenitra'],
      avatarInitials: 'AM',
      active: true,
      createdAt: '2025-03-10T08:00:00Z',
    },
    {
      id: 'user-sup-3',
      name: 'Khalid Alami',
      email: 'sup.casa@autobarriere.ma',
      passwordHash: defaultPwdHash,
      role: 'supervisor',
      assignedFactoryIds: ['fac-casa'],
      avatarInitials: 'KA',
      active: true,
      createdAt: '2025-06-01T08:00:00Z',
    },
    {
      id: 'user-fm-1',
      name: 'Karim Tazi (TFZ)',
      email: 'usine.tfz@client.ma',
      passwordHash: defaultPwdHash,
      role: 'factory_manager',
      factoryId: 'fac-tfz',
      avatarInitials: 'KT',
      active: true,
      createdAt: '2025-01-15T08:00:00Z',
    },
    {
      id: 'user-fm-2',
      name: 'Nadia El Fassi (Kénitra)',
      email: 'usine.kenitra@client.ma',
      passwordHash: defaultPwdHash,
      role: 'factory_manager',
      factoryId: 'fac-kenitra',
      avatarInitials: 'NF',
      active: true,
      createdAt: '2025-03-01T08:00:00Z',
    },
    {
      id: 'user-fm-3',
      name: 'Rachid Berrada (Casa)',
      email: 'usine.casa@client.ma',
      passwordHash: defaultPwdHash,
      role: 'factory_manager',
      factoryId: 'fac-casa',
      avatarInitials: 'RB',
      active: true,
      createdAt: '2025-06-01T08:00:00Z',
    },
    {
      id: 'user-fm-4',
      name: 'Samir Benjelloun (Tanger Med)',
      email: 'usine.tangermed@client.ma',
      passwordHash: defaultPwdHash,
      role: 'factory_manager',
      factoryId: 'fac-tmed',
      avatarInitials: 'SB',
      active: true,
      createdAt: '2026-01-15T08:00:00Z',
    },
    ...employeeUsers,
  ];

  const leaveRequests: LeaveRequest[] = [
    {
      id: 'lr-1',
      employeeId: 'emp-001',
      type: 'Congé annuel',
      startDate: isoDateOffset(5),
      endDate: isoDateOffset(9),
      daysCount: 5,
      reason: 'Congé annuel planifié avec accord chef de ligne',
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      createdAt: isoDateOffset(-2) + 'T10:00:00Z',
    },
    {
      id: 'lr-2',
      employeeId: 'emp-014',
      type: 'Événement familial',
      startDate: isoDateOffset(3),
      endDate: isoDateOffset(5),
      daysCount: 3,
      reason: 'Mariage familial à Fès',
      status: 'pending',
      reviewedBy: null,
      reviewedAt: null,
      createdAt: isoDateOffset(-1) + 'T14:20:00Z',
    },
    {
      id: 'lr-3',
      employeeId: 'emp-062',
      type: 'Congé annuel',
      startDate: isoDateOffset(-10),
      endDate: isoDateOffset(-8),
      daysCount: 3,
      reason: 'Repos annuel',
      status: 'approved',
      reviewedBy: 'Salma El Ouazzani',
      reviewedAt: isoDateOffset(-12) + 'T11:00:00Z',
      createdAt: isoDateOffset(-14) + 'T09:00:00Z',
    },
  ];

  const evaluations: Evaluation[] = [
    {
      id: 'ev-1',
      employeeId: 'emp-001',
      factoryId: 'fac-tfz',
      evaluatorId: 'user-fm-1',
      evaluatorName: 'Karim Tazi (TFZ)',
      period: '2026-11',
      scores: { quality: 5, productivity: 4, punctuality: 5, safety: 5, attitude: 5 },
      averageScore: 4.8,
      comments: 'Excellente maîtrise du poste CNC, zéro rebut sur la période.',
      createdAt: isoDateOffset(-6) + 'T16:00:00Z',
    },
    {
      id: 'ev-2',
      employeeId: 'emp-061',
      factoryId: 'fac-kenitra',
      evaluatorId: 'user-fm-2',
      evaluatorName: 'Nadia El Fassi (Kénitra)',
      period: '2026-11',
      scores: { quality: 5, productivity: 5, punctuality: 4, safety: 5, attitude: 5 },
      averageScore: 4.8,
      comments: 'Contrôle qualité rigoureux sur faisceaux haute tension.',
      createdAt: isoDateOffset(-5) + 'T15:30:00Z',
    },
    {
      id: 'ev-3',
      employeeId: 'emp-003',
      factoryId: 'fac-casa',
      evaluatorId: 'user-sup-3',
      evaluatorName: 'Khalid Alami',
      period: '2026-11',
      scores: { quality: 4, productivity: 4, punctuality: 3, safety: 5, attitude: 4 },
      averageScore: 4.0,
      comments: 'Bon travail sur presse d’injection, ponctualité à améliorer le lundi.',
      createdAt: isoDateOffset(-4) + 'T11:20:00Z',
    },
  ];

  const incidents: Incident[] = [
    {
      id: 'inc-1',
      factoryId: 'fac-tfz',
      employeeId: 'emp-005',
      reportedById: 'user-fm-1',
      reportedByName: 'Karim Tazi (TFZ)',
      type: 'quality_nc',
      severity: 'medium',
      title: 'Lot 402 — Écart dimensionnel détecté sur bride M8',
      description: 'Dérive d’outil sur centre CNC #2 interceptée lors du contrôle AQL. Isolation de 18 pièces sans départ client.',
      occurredAt: isoDateOffset(-3),
      status: 'resolved',
      resolutionNotes: 'Recalibrage broche effectué et double contrôle validé par CQ-DIM.',
      createdAt: isoDateOffset(-3) + 'T14:15:00Z',
    },
    {
      id: 'inc-2',
      factoryId: 'fac-casa',
      employeeId: 'emp-011',
      reportedById: 'user-sup-3',
      reportedByName: 'Khalid Alami',
      type: 'safety_near_miss',
      severity: 'low',
      title: 'Oubli port lunettes de protection zone ébavurage',
      description: 'Rappel sécurité immédiat effectué sur poste P1 lors de la prise de poste après-midi.',
      occurredAt: isoDateOffset(-1),
      status: 'open',
      createdAt: isoDateOffset(-1) + 'T15:00:00Z',
    },
  ];

  const jobOffers: JobOffer[] = [
    {
      id: 'job-1',
      title: 'Opérateur Machine CNC (H/F)',
      positionId: 'pos-op-cnc',
      city: 'Tanger Free Zone',
      sector: 'Automobile',
      contractType: 'CDI',
      salaryRange: '4 200 – 5 400 MAD + Primes équipe',
      positionsCount: 12,
      description: 'Nous recrutons des opérateurs CNC pour nos usines partenaires à Tanger Free Zone. Formation sécurité et prise en main assurées.',
      requirements: ['Bac Pro / Qualification ISTA en fabrication mécanique', 'Lecture de plans techniques', 'Disponibilité en 3x8'],
      published: true,
      createdAt: isoDateOffset(-15) + 'T09:00:00Z',
    },
    {
      id: 'job-2',
      title: 'Contrôleur Qualité Faisceaux Automobiles (H/F)',
      positionId: 'pos-qc-vis',
      city: 'Kénitra',
      sector: 'Câblage Automobile',
      contractType: 'CDD',
      salaryRange: '4 500 – 5 800 MAD',
      positionsCount: 8,
      description: 'Contrôle visuel, tests électriques sur banc TSK et validation AQL sur lignes de câblage à l’Atlantic Free Zone.',
      requirements: ['Expérience 6 mois en contrôle qualité câblage', 'Rigueur et acuité visuelle', 'Connaissance normes IATF 16949 appréciée'],
      published: true,
      createdAt: isoDateOffset(-12) + 'T10:00:00Z',
    },
    {
      id: 'job-3',
      title: 'Opérateur Presse à Injection Plastique (H/F)',
      positionId: 'pos-op-inj',
      city: 'Casablanca',
      sector: 'Plasturgie',
      contractType: 'Intérim',
      salaryRange: '3 800 – 4 600 MAD + Transport',
      positionsCount: 15,
      description: 'Conduite de presses à injection, ébavurage, contrôle visuel premier niveau et conditionnement à Ain Sebaa.',
      requirements: ['Expérience industrielle souhaitée', 'Esprit d’équipe et ponctualité', 'Respect strict des consignes EPI'],
      published: true,
      createdAt: isoDateOffset(-9) + 'T11:00:00Z',
    },
    {
      id: 'job-4',
      title: 'Contrôleur Qualité Métrologie MMT (H/F)',
      positionId: 'pos-qc-dim',
      city: 'Tanger Med',
      sector: 'Métallurgie',
      contractType: 'CDI',
      salaryRange: '5 200 – 6 500 MAD',
      positionsCount: 4,
      description: 'Contrôle dimensionnel de haute précision sur pièces usinées automobile au sein de Tanger Automotive City.',
      requirements: ['Technicien spécialisé génie mécanique / qualité', 'Maîtrise micromètre, pied à coulisse, colonne de mesure', 'Français technique lu et écrit'],
      published: true,
      createdAt: isoDateOffset(-6) + 'T14:00:00Z',
    },
    {
      id: 'job-5',
      title: 'Opérateur Assemblage Câblage (H/F)',
      positionId: 'pos-op-cab',
      city: 'Kénitra',
      sector: 'Câblage Automobile',
      contractType: 'ANAPEC',
      salaryRange: '3 600 – 4 200 MAD + Transport assuré',
      positionsCount: 20,
      description: 'Intégrez nos équipes d’assemblage à Kénitra avec parcours de formation rémunéré de 15 jours.',
      requirements: ['Niveau Bac ou formation professionnelle', 'Dextérité manuelle', 'Aucune expérience exigée — formation interne'],
      published: true,
      createdAt: isoDateOffset(-3) + 'T08:30:00Z',
    },
  ];

  const stages: Application['stage'][] = ['new', 'screening', 'interview', 'test', 'accepted', 'rejected'];
  const applications: Application[] = Array.from({ length: 20 }, (_, i) => {
    const fn = FIRST_NAMES[(i + 7) % FIRST_NAMES.length];
    const ln = LAST_NAMES[(i + 5) % LAST_NAMES.length];
    const offer = jobOffers[i % jobOffers.length];
    return {
      id: `app-${i + 1}`,
      jobOfferId: i % 5 === 4 ? null : offer.id,
      firstName: fn,
      lastName: ln,
      email: `${fn.toLowerCase().replace(/\s+/g, '')}.${ln.toLowerCase().replace(/\s+/g, '')}@gmail.com`,
      phone: `+212 6${String(50 + i).padStart(2, '0')} 44 12 ${String(10 + i).padStart(2, '0')}`,
      cin: `CD${400100 + i * 29}`,
      city: offer.city,
      targetPosition: offer.title,
      experienceYears: (i % 5) + 1,
      cvFileName: `CV_${fn}_${ln.replace(/\s+/g, '_')}.pdf`,
      consentLoi0908: true,
      stage: stages[i % stages.length],
      notes: i % 2 === 0 ? [{ id: `note-${i}`, authorName: 'Salma El Ouazzani', text: 'Profil vérifié par téléphone, disponible immédiatement.', createdAt: isoDateOffset(-2) + 'T11:00:00Z' }] : [],
      createdAt: isoDateOffset(-(20 - i)) + 'T10:30:00Z',
    };
  });

  const staffRequests: StaffRequest[] = [
    {
      id: 'sr-1',
      factoryId: 'fac-tfz',
      companyName: 'Maghreb Automotive Assemblies SARL',
      contactName: 'Karim Tazi',
      contactEmail: 'usine.tfz@client.ma',
      contactPhone: '+212 539 39 48 10',
      city: 'Tanger Free Zone',
      positionTitle: 'Opérateur Machine CNC',
      positionId: 'pos-op-cnc',
      profilesCount: 6,
      startDate: isoDateOffset(10),
      durationMonths: 6,
      shiftPreference: 'Équipe Matin & Après-midi (2x8)',
      notes: 'Démarrage nouvelle référence carter moteur semaine 51.',
      status: 'in_progress',
      linkedAssignmentIds: [],
      createdAt: isoDateOffset(-4) + 'T09:15:00Z',
    },
    {
      id: 'sr-2',
      factoryId: 'fac-kenitra',
      companyName: 'Atlas Câblage & Faisceaux SA',
      contactName: 'Nadia El Fassi',
      contactEmail: 'usine.kenitra@client.ma',
      contactPhone: '+212 537 82 14 90',
      city: 'Kénitra',
      positionTitle: 'Contrôleur Qualité Finale & Faisceaux',
      positionId: 'pos-qc-vis',
      profilesCount: 4,
      startDate: isoDateOffset(14),
      durationMonths: 12,
      shiftPreference: '3x8 rotatif',
      notes: 'Habilitation contrôle visuel AQL exigée dès le jour 1.',
      status: 'pending',
      linkedAssignmentIds: [],
      createdAt: isoDateOffset(-1) + 'T16:40:00Z',
    },
    {
      id: 'sr-3',
      factoryId: 'fac-casa',
      companyName: 'Plasturgie Industrielle du Maroc',
      contactName: 'Rachid Berrada',
      contactEmail: 'usine.casa@client.ma',
      contactPhone: '+212 522 35 61 20',
      city: 'Casablanca',
      positionTitle: 'Opérateur Plasturgie / Injection',
      positionId: 'pos-op-inj',
      profilesCount: 5,
      startDate: isoDateOffset(-15),
      durationMonths: 3,
      shiftPreference: 'Équipe Nuit',
      notes: 'Pic de production fin d’année.',
      status: 'fulfilled',
      linkedAssignmentIds: ['asg-003', 'asg-007'],
      createdAt: isoDateOffset(-20) + 'T11:00:00Z',
    },
  ];

  const cmsPages: CmsPage[] = [
    {
      slug: 'home',
      titleFr: 'Accueil',
      titleAr: 'الرئيسية',
      titleEn: 'Home',
      heroTitleFr: 'La main-d’œuvre industrielle qualifiée, opérationnelle sur vos lignes dès le premier jour.',
      heroTitleAr: 'يد عاملة صناعية مؤهلة وجاهزة للعمل على خطوط الإنتاج منذ اليوم الأول.',
      heroTitleEn: 'Qualified industrial operators and quality controllers, ready on your production lines from day one.',
      heroSubtitleFr: 'AutoBarrière recrute, forme et supervise vos opérateurs machine et contrôleurs qualité dans les pôles industriels du Maroc : Tanger, Kénitra et Casablanca.',
      heroSubtitleAr: 'تقوم شركة AutoBarrière بتوظيف وتكوين والإشراف على مشغلي الآلات ومراقبي الجودة في الأقطاب الصناعية بالمغرب: طنجة، القنيطرة والدار البيضاء.',
      heroSubtitleEn: 'AutoBarrière recruits, trains, and supervises machine operators and quality controllers across Morocco’s leading industrial zones: Tangier, Kenitra, and Casablanca.',
      bodyFr: 'Partenaire de confiance des équipementiers automobiles et industriels au Maroc, AutoBarrière assure un suivi quotidien des présences, de la sécurité et de la performance.',
      bodyAr: 'شريك موثوق لمصنعي المعدات الصناعية والسيارات في المغرب، نضمن تتبعاً يومياً للحضور والسلامة والأداء.',
      bodyEn: 'Trusted partner to automotive and industrial manufacturers in Morocco, ensuring daily attendance, safety, and quality tracking.',
      updatedAt: '2026-12-01T10:00:00Z',
    },
    {
      slug: 'about',
      titleFr: 'À propos d’AutoBarrière',
      titleAr: 'عن AutoBarrière',
      titleEn: 'About AutoBarrière',
      heroTitleFr: '12 ans d’expertise au cœur de l’industrie marocaine.',
      heroTitleAr: '12 سنة من الخبرة في قلب الصناعة المغربية.',
      heroTitleEn: '12 years of expertise at the heart of Moroccan industry.',
      heroSubtitleFr: 'Née à Tanger pour répondre aux exigences de précision des chaînes de production export, AutoBarrière allie rigueur RH et présence terrain permanente.',
      heroSubtitleAr: 'تأسست في طنجة لتلبية متطلبات الدقة في سلاسل الإنتاج التصديرية، وتجمع بين الصرامة في الموارد البشرية والتواجد الميداني الدائم.',
      heroSubtitleEn: 'Founded in Tangier to meet the precision standards of export manufacturing, AutoBarrière combines HR rigor with permanent shop-floor supervision.',
      bodyFr: 'Nos trois piliers — Sécurité Zéro Accident, Qualité Certifiée et Fiabilité des Relèves — garantissent à nos clients industriels une continuité de production sans rupture.',
      bodyAr: 'ركائزنا الثلاث — السلامة، الجودة المعتمدة، وموثوقية المناوبات — تضمن لعملائنا استمرارية الإنتاج دون انقطاع.',
      bodyEn: 'Our three pillars — Zero-Accident Safety, Certified Quality, and Shift Reliability — guarantee uninterrupted factory production.',
      updatedAt: '2026-12-01T10:00:00Z',
    },
  ];

  const partners: Partner[] = [
    { id: 'p-1', name: 'Maghreb Automotive Assemblies', sector: 'Automobile', city: 'Tanger Free Zone' },
    { id: 'p-2', name: 'Atlas Câblage & Faisceaux', sector: 'Câblage', city: 'Kénitra' },
    { id: 'p-3', name: 'Plasturgie Industrielle du Maroc', sector: 'Plasturgie', city: 'Casablanca' },
    { id: 'p-4', name: 'Mécanique Précision Détroit', sector: 'Métallurgie', city: 'Tanger Med' },
    { id: 'p-5', name: 'AéroComposants Nord', sector: 'Usinage', city: 'Tanger' },
  ];

  const testimonials: Testimonial[] = [
    {
      id: 't-1',
      authorName: 'Karim Tazi',
      role: 'Directeur d’Usine',
      company: 'Maghreb Automotive Assemblies',
      city: 'Tanger Free Zone',
      quoteFr: 'Avant AutoBarrière, notre turnover sur les postes CNC de nuit freinait nos cadences export. En six mois, le taux de présence a atteint 97,8 % avec des relevés d’heures irréprochables.',
      quoteAr: 'قبل العمل مع AutoBarrière، كان دوران العمال في نوبات الليل يؤثر على وتيرة التصدير. في ستة أشهر وصلنا إلى 97.8% من نسبة الحضور.',
      quoteEn: 'Before AutoBarrière, night-shift CNC turnover slowed our export schedules. Within six months, attendance reached 97.8% with transparent hour logs.',
      metric: '97,8 % de présence sur 3 shifts',
    },
    {
      id: 't-2',
      authorName: 'Nadia El Fassi',
      role: 'Responsable Qualité Site',
      company: 'Atlas Câblage & Faisceaux',
      city: 'Kénitra',
      quoteFr: 'Leurs contrôleurs qualité maîtrisent nos gammes AQL dès leur intégration. Le portail client nous donne une visibilité immédiate sur chaque poste et chaque évaluation.',
      quoteAr: 'مراقبو الجودة لديهم يتقنون معايير الفحص منذ اليوم الأول، والبوابة الرقمية تمنحنا رؤية فورية لكل منصب.',
      quoteEn: 'Their quality controllers master our AQL standards from day one. The factory portal gives us immediate visibility over every line and evaluation.',
      metric: '-42 % de non-conformités en 4 mois',
    },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'notif-1',
      targetRoles: ['super_admin', 'hr_manager'],
      title: 'Documents expirant sous 30 jours',
      message: '6 dossiers employés (aptitudes médicales / CDD) expirent dans les 30 prochains jours.',
      category: 'document',
      readByUserIds: [],
      linkTo: '/app/employees',
      createdAt: isoDateOffset(0) + 'T08:00:00Z',
    },
    {
      id: 'notif-2',
      targetRoles: ['super_admin', 'hr_manager'],
      title: 'Nouvelle demande de personnel — Kénitra',
      message: 'Atlas Câblage & Faisceaux demande 4 contrôleurs qualité pour démarrage sous 14 jours.',
      category: 'staff_request',
      readByUserIds: [],
      linkTo: '/app/staff-requests',
      createdAt: isoDateOffset(-1) + 'T16:45:00Z',
    },
    {
      id: 'notif-3',
      targetRoles: ['super_admin', 'hr_manager'],
      title: '2 demandes de congé en attente',
      message: 'Youssef El Amrani et Amine Idrissi attendent une validation RH.',
      category: 'leave',
      readByUserIds: [],
      linkTo: '/app/leaves',
      createdAt: isoDateOffset(-1) + 'T14:25:00Z',
    },
  ];

  const activityLogs: ActivityLog[] = [
    {
      id: 'log-1',
      userId: 'user-admin-1',
      userName: 'Hassan Benali',
      userRole: 'super_admin',
      action: 'INITIALISATION_SYSTEME',
      entityType: 'system',
      entityId: 'platform',
      details: 'Déploiement base de données AutoBarrière : 4 usines, 80 employés, 72 affectations actives.',
      createdAt: isoDateOffset(-2) + 'T08:00:00Z',
    },
    {
      id: 'log-2',
      userId: 'user-fm-1',
      userName: 'Karim Tazi (TFZ)',
      userRole: 'factory_manager',
      action: 'EVALUATION_CREEE',
      entityType: 'evaluation',
      entityId: 'ev-1',
      details: 'Évaluation mensuelle soumise pour AB-2026-001 (Note moyenne : 4.8/5).',
      createdAt: isoDateOffset(-6) + 'T16:00:00Z',
    },
  ];

  const inspectionSheets = [
    {
      id: 'insp-for-004-20261209',
      documentCode: 'FOR-INS-004' as const,
      date: isoDateOffset(0),
      shift: 'M' as const,
      factoryId: 'fac-tfz',
      clientMission: 'Maghreb Automotive Assemblies — Tri Mur Qualité Renault',
      productReference: '745L77405R CAL PLC HBT AV G BJI EPS35-I',
      rows: [
        {
          id: 'row-seed-1',
          lineNumber: 1,
          inspectorName: 'Nadia Benjelloun',
          inspectorMatricule: 'AB-2026-004',
          lotDate: isoDateOffset(0),
          traceabilityNumber: '52791507208',
          productRef: '745L77405R',
          productDesignation: '745L77405R CAL PLC HBT AV G BJI EPS35-I',
          supplierRef: '2949991',
          confirmationNumber: '11248290',
          manufacturingOrder: '52791507 208/250',
          qtySorted: 40,
          qtyOk: 38,
          qtyNok: 2,
          comments: '2 pièces rayure surface — écartées en bac rouge',
          scannedBarcodes: ['P745L77405R', 'H52791507208', 'Q40', '30S2949991', '11248290'],
          scannedAt: isoDateOffset(0) + 'T07:45:00Z',
        },
        {
          id: 'row-seed-2',
          lineNumber: 2,
          inspectorName: 'Youssef El Amrani',
          inspectorMatricule: 'AB-2026-001',
          lotDate: isoDateOffset(0),
          traceabilityNumber: '52791507209',
          productRef: '745L77405R',
          productDesignation: '745L77405R CAL PLC HBT AV G BJI EPS35-I',
          supplierRef: '2949991',
          confirmationNumber: '11248291',
          manufacturingOrder: '52791507 209/250',
          qtySorted: 40,
          qtyOk: 40,
          qtyNok: 0,
          comments: 'Lot conforme — étiquette verte validée',
          scannedBarcodes: ['P745L77405R', 'H52791507209', 'Q40', '30S2949991'],
          scannedAt: isoDateOffset(0) + 'T08:15:00Z',
        },
      ],
      createdByUserId: 'user-sup-1',
      createdByName: 'Karim El Mansouri',
      status: 'validated' as const,
      syncedAt: isoDateOffset(0) + 'T08:20:00Z',
      createdAt: isoDateOffset(0) + 'T07:30:00Z',
      updatedAt: isoDateOffset(0) + 'T08:20:00Z',
    },
  ];

  return {
    settings: {
      companyName: 'AUTOBARRIER CONTROL',
      legalForm: 'SARL',
      capital: '100 000 DHS',
      ice: '',
      rc: 'Tanger N° 173815',
      address: 'Av. Al Qods, Imcopa Lt 2, N° 11, 3ème Étage, Aouama, Tanger, Maroc',
      city: 'Tanger',
      phone: '+212 660 206 465',
      whatsapp: '+212 660 206 465',
      email: 'contact@autobarrier-ma.com',
      website: 'https://autobarrier-ma.com',
      charikaUrl: 'https://charika.ma/societe-autobarrier-control-1446427',
      activity:
        'Services annexes à la production, logistique, ingénierie, contrôle qualité et assurance qualité (tri industriel, murs qualité, retouche).',
      primaryColor: '#0F2A44',
      accentColor: '#F97316',
      defaultLeaveDaysPerYear: 18,
    },
    users,
    factories,
    productionLines,
    positions,
    shifts,
    employees,
    assignments,
    attendances,
    leaveRequests,
    evaluations,
    incidents,
    jobOffers,
    applications,
    staffRequests,
    contactMessages: [],
    cmsPages,
    partners,
    testimonials,
    notifications,
    activityLogs,
    inspectionSheets,
  };
}
