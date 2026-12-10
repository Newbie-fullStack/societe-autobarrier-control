export type Role =
  | 'super_admin'
  | 'hr_manager'
  | 'supervisor'
  | 'factory_manager'
  | 'employee';

export type EmployeeStatus = 'active' | 'on_mission' | 'available' | 'suspended' | 'exited';
export type ContractType = 'CDI' | 'CDD' | 'Intérim' | 'ANAPEC';
export type PositionCategory = 'operator' | 'quality_controller' | 'team_lead';
export type AttendanceStatus = 'present' | 'absent' | 'late' | 'justified';
export type AssignmentStatus = 'active' | 'planned' | 'completed' | 'transferred' | 'cancelled';
export type LeaveStatus = 'pending' | 'approved' | 'rejected';
export type ApplicationStage = 'new' | 'screening' | 'interview' | 'test' | 'accepted' | 'rejected';
export type StaffRequestStatus = 'pending' | 'in_progress' | 'fulfilled' | 'cancelled';
export type IncidentSeverity = 'low' | 'medium' | 'high' | 'critical';
export type IncidentType = 'work_accident' | 'quality_nc' | 'disciplinary' | 'safety_near_miss';
export type IncidentStatus = 'open' | 'investigating' | 'resolved' | 'closed';

export interface User {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  factoryId?: string; // Scoped factory for factory_manager
  assignedFactoryIds?: string[]; // Scoped factories for supervisor
  employeeId?: string; // Linked employee for employee role
  avatarInitials: string;
  active: boolean;
  createdAt: string;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  factoryId?: string;
  assignedFactoryIds?: string[];
  employeeId?: string;
  avatarInitials: string;
  active: boolean;
}

export interface CompanySettings {
  companyName: string;
  legalForm?: string;
  capital?: string;
  ice: string;
  rc: string;
  address: string;
  city: string;
  phone: string;
  whatsapp: string;
  email: string;
  website?: string;
  charikaUrl?: string;
  activity?: string;
  primaryColor: string;
  accentColor: string;
  defaultLeaveDaysPerYear: number;
}

export interface ProductionLine {
  id: string;
  factoryId: string;
  name: string;
  code: string;
  sector: string;
  quotaMorning: number;
  quotaAfternoon: number;
  quotaNight: number;
}

export interface Position {
  id: string;
  code: string;
  title: string;
  category: PositionCategory;
  description: string;
}

export interface FactoryPositionRate {
  positionId: string;
  hourlyRateMad: number;
  overtimeMultiplier: number;
}

export interface Factory {
  id: string;
  name: string;
  ice: string;
  sector: string;
  city: string;
  address: string;
  coordinates: { lat: number; lng: number };
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  contractStart: string;
  contractEnd: string;
  contractRef: string;
  status: 'active' | 'pending' | 'suspended';
  positionRates: FactoryPositionRate[];
  deletedAt?: string | null;
  createdAt: string;
}

export interface EmployeeDocument {
  id: string;
  type: 'Contrat' | 'CIN' | 'Attestation CNSS' | 'Aptitude Médicale' | 'Certification';
  label: string;
  fileName: string;
  expiresAt?: string;
  uploadedAt: string;
}

export interface Employee {
  id: string;
  matricule: string;
  firstName: string;
  lastName: string;
  cin: string;
  phone: string;
  email: string;
  city: string;
  address: string;
  hireDate: string;
  contractType: ContractType;
  positionId: string;
  category: PositionCategory;
  skills: string[];
  machines: string[];
  certifications: string[];
  status: EmployeeStatus;
  leaveBalanceDays: number;
  documents: EmployeeDocument[];
  deletedAt?: string | null;
  createdAt: string;
}

export interface Shift {
  id: string;
  code: 'MATIN' | 'APRES_MIDI' | 'NUIT';
  name: string;
  startTime: string;
  endTime: string;
  breakMinutes: number;
}

export interface Assignment {
  id: string;
  employeeId: string;
  factoryId: string;
  productionLineId: string;
  positionId: string;
  shiftId: string;
  startDate: string;
  endDate: string | null;
  status: AssignmentStatus;
  notes?: string;
  createdAt: string;
}

export interface Attendance {
  id: string;
  employeeId: string;
  factoryId: string;
  shiftId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  checkIn: string | null;
  checkOut: string | null;
  normalHours: number;
  overtimeHours: number;
  validatedBy: string | null;
  validatedAt: string | null;
  notes?: string;
}

export interface LeaveRequest {
  id: string;
  employeeId: string;
  type: 'Congé annuel' | 'Maladie' | 'Événement familial' | 'Sans solde';
  startDate: string;
  endDate: string;
  daysCount: number;
  reason: string;
  status: LeaveStatus;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface Evaluation {
  id: string;
  employeeId: string;
  factoryId: string;
  evaluatorId: string;
  evaluatorName: string;
  period: string; // e.g., 2026-11
  scores: {
    quality: number; // 1-5
    productivity: number;
    punctuality: number;
    safety: number;
    attitude: number;
  };
  averageScore: number;
  comments: string;
  createdAt: string;
}

export interface Incident {
  id: string;
  factoryId: string;
  employeeId?: string;
  reportedById: string;
  reportedByName: string;
  type: IncidentType;
  severity: IncidentSeverity;
  title: string;
  description: string;
  occurredAt: string;
  status: IncidentStatus;
  resolutionNotes?: string;
  createdAt: string;
}

export interface JobOffer {
  id: string;
  title: string;
  positionId: string;
  city: string;
  sector: string;
  contractType: ContractType;
  salaryRange: string;
  positionsCount: number;
  description: string;
  requirements: string[];
  published: boolean;
  createdAt: string;
}

export interface ApplicationNote {
  id: string;
  authorName: string;
  text: string;
  createdAt: string;
}

export interface Application {
  id: string;
  jobOfferId: string | null; // null = candidature spontanée
  firstName: string;
  lastName: string;
  email: string;
  phone: string;
  cin: string;
  city: string;
  targetPosition: string;
  experienceYears: number;
  cvFileName: string;
  consentLoi0908: boolean;
  stage: ApplicationStage;
  notes: ApplicationNote[];
  convertedEmployeeId?: string;
  createdAt: string;
}

export interface StaffRequest {
  id: string;
  factoryId: string | null;
  companyName: string;
  contactName: string;
  contactEmail: string;
  contactPhone: string;
  city: string;
  positionTitle: string;
  positionId: string;
  profilesCount: number;
  startDate: string;
  durationMonths: number;
  shiftPreference: string;
  notes: string;
  status: StaffRequestStatus;
  linkedAssignmentIds: string[];
  createdAt: string;
}

export interface ContactMessage {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  subject: string;
  message: string;
  createdAt: string;
}

export interface CmsPage {
  slug: string;
  titleFr: string;
  titleAr: string;
  titleEn: string;
  heroTitleFr: string;
  heroTitleAr: string;
  heroTitleEn: string;
  heroSubtitleFr: string;
  heroSubtitleAr: string;
  heroSubtitleEn: string;
  bodyFr: string;
  bodyAr: string;
  bodyEn: string;
  updatedAt: string;
}

export interface Partner {
  id: string;
  name: string;
  sector: string;
  city: string;
}

export interface Testimonial {
  id: string;
  authorName: string;
  role: string;
  company: string;
  city: string;
  quoteFr: string;
  quoteAr: string;
  quoteEn: string;
  metric: string;
}

export interface AppNotification {
  id: string;
  targetRoles: Role[];
  targetUserId?: string;
  title: string;
  message: string;
  category: 'recruitment' | 'leave' | 'document' | 'attendance' | 'staff_request' | 'incident';
  readByUserIds: string[];
  linkTo: string;
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  userName: string;
  userRole: Role;
  action: string;
  entityType: string;
  entityId: string;
  details: string;
  createdAt: string;
}

export type InspectionShift = 'M' | 'AM' | 'N';

export interface InspectionRow {
  id: string;
  lineNumber: number;
  inspectorName: string;
  inspectorMatricule: string;
  lotDate: string;
  traceabilityNumber: string;
  productRef: string;
  productDesignation: string;
  supplierRef?: string;
  confirmationNumber?: string;
  manufacturingOrder?: string;
  qtySorted: number;
  qtyOk: number;
  qtyNok: number;
  comments: string;
  scannedBarcodes?: string[];
  scannedAt: string;
}

export interface InspectionSheet {
  id: string;
  documentCode: 'FOR-INS-004';
  date: string;
  shift: InspectionShift;
  factoryId: string;
  clientMission: string;
  productReference: string;
  rows: InspectionRow[];
  createdByUserId: string;
  createdByName: string;
  status: 'draft' | 'validated';
  syncedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface DatabaseSchema {
  settings: CompanySettings;
  users: User[];
  factories: Factory[];
  productionLines: ProductionLine[];
  positions: Position[];
  shifts: Shift[];
  employees: Employee[];
  assignments: Assignment[];
  attendances: Attendance[];
  leaveRequests: LeaveRequest[];
  evaluations: Evaluation[];
  incidents: Incident[];
  jobOffers: JobOffer[];
  applications: Application[];
  staffRequests: StaffRequest[];
  contactMessages: ContactMessage[];
  cmsPages: CmsPage[];
  partners: Partner[];
  testimonials: Testimonial[];
  notifications: AppNotification[];
  activityLogs: ActivityLog[];
  inspectionSheets: InspectionSheet[];
}

