export interface User {
  'User ID': string;
  'Full Name': string;
  Email: string;
  Phone: string;
  'Shakha ID': string;
  'Shakha Name': string;
  Area: string;
  'Registration Date': string;
  'Last Login': string;
  'Account Status': string;
  Address?: string;
  Country?: string;
  'Emergency Contact'?: string;
  'GDPR Consent'?: string;
  'Consent Date'?: string;
  Role?: 'Participant' | 'Shakha Coordinator' | 'Admin' | 'Super Admin';
  // Returned by login / adminLogin only
  mustChangePassword?: boolean;
  sessionToken?: string;
}

export interface Participant {
  'Participant ID': string;
  'Primary User ID': string;
  'Participant Name': string;
  Age: number | string;
  'Date of Birth': string;
  'Participant Type': 'Primary' | 'Family' | 'Guest';
  Relationship: string;
  Gender: string;
  'Shakha ID': string;
  'Shakha Name': string;
  Area: string;
  'Active Status': string;
  'Created Date': string;
  Address?: string;
  Phone?: string;
  Email?: string;
  'Emergency Contact'?: string;
  'GDPR Consent'?: string;
  'Consent Date'?: string;
}

export interface Shakha {
  'Shakha ID': string;
  'Shakha Name': string;
  Area: string;
  City: string;
  Address: string;
  'Day of Week': string;
  'Start Time': string;
  'End Time': string;
  'Coordinator Name': string;
  'Coordinator Contact': string;
  'Active Status': string;
  Venue?: string;
  'Location Type'?: 'Indoor' | 'Outdoor';
  'Hall/Room Details'?: string;
  'Map Link'?: string;
  'Coordinator User ID'?: string;
}

export interface ScheduleEntry {
  'Schedule ID': string;
  'Shakha ID': string;
  'Shakha Name': string;
  Date: string;
  Day: string;
  'Start Time': string;
  'End Time': string;
  Location: string;
  Status: 'Scheduled' | 'Cancelled' | 'Completed' | 'Special Event';
  Notes: string;
  'Publish Status'?: 'Draft' | 'Published';
  'Day Schedule'?: string; // free-form, time-per-line run-of-show text
}

export interface ScheduleActivity {
  'Activity Row ID': string;
  'Schedule ID': string;
  Sequence: number | string;
  'Activity Time': string;
  'Activity Name': string;
  'Responsible Person': string;
  Remarks: string;
}

export type AttendanceResponse = 'Yes' | 'No' | 'Not Sure' | 'No Response';

export interface AttendanceRecord {
  'Attendance ID': string;
  'Schedule ID': string;
  'Shakha ID': string;
  'Shakha Name': string;
  'Shakha Date': string;
  'Participant ID': string;
  'Participant Name': string;
  'Primary User ID': string;
  'Attendance Response': AttendanceResponse;
  'Response Date/Time': string;
  'Last Updated': string;
}

export interface Activity {
  'Activity ID': string;
  'Activity Name': string;
  Description: string;
  Category: string;
  'Image/Thumbnail URL': string;
  'Repository Link': string;
  'Display Order': number;
  'Active Status': string;
}

export interface RepositoryResource {
  'Resource ID': string;
  'Resource Name': string;
  Category: string;
  Description: string;
  'Resource Type': string;
  URL: string;
  'Age Group': string;
  Language: string;
  'Display Order': number;
  'Active Status': string;
}

export interface DashboardBundle {
  user: User;
  shakha: Shakha | null;
  nextSchedule: ScheduleEntry | null;
  scheduleActivities: ScheduleActivity[];
  participants: Participant[];
  attendance: AttendanceRecord[];
  isCoordinator: boolean;
  // True when user.Role === 'Admin'. An Admin is a super-user: they are not
  // tied to one Shakha, so the Coordinator Dashboard shows a Shakha picker
  // instead of loading `shakha` directly. Backend (getMyDashboard) should
  // set this — see note in pages/coordinator/index.tsx if it isn't yet.
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
}

export interface CoordinatorSummary {
  totalParticipants: number;
  adults: number;
  children: number;
  male: number;
  female: number;
  families: number;
  newParticipants: number;
}

export interface CoordinatorDashboardBundle {
  shakha: Shakha;
  summary: CoordinatorSummary;
  nextSchedule: ScheduleEntry | null;
  nextShakhaAttendance: {
    going: number;
    maybe: number;
    notGoing: number;
    total: number;
    names?: Record<'going' | 'maybe' | 'notGoing', { participantId: string; name: string; type: string }[]>;
  };
  sessionsConducted: number;
  upcomingSessions: number;
}

export interface AdminSummary {
  totalUsers: number;
  totalParticipants: number;
  totalShakhas: number;
  totalAreas: number;
  confirmedForNextShakha: number;
  notAttending: number;
  notSure: number;
  noResponse: number;
}

export interface AreaOverviewRow {
  area: string;
  shakhas: number;
  participants: number;
  confirmed: number;
}

// --- Community Activities (My Shakha "Activities" card) ---
// Separate from `Activity` above, which is the home-page activity cards.
// 'Type' drives which panel renders: 'Reading Marathon' | 'Exercise Marathon' | 'Event'.
// Event Time/Location/Dress Code/Day Schedule are only populated for 'Event' type activities.

export interface CommunityActivity {
  'Activity ID': string;
  'Activity Name': string;
  'Type': string; // 'Reading Marathon' | 'Exercise Marathon' | 'Event'
  'Description': string;
  'Start Date': string;
  'End Date': string;
  'Shakha ID': string;
  'Status': 'Upcoming' | 'Ongoing' | 'Historical'; // computed by the backend, not stored
  'Event Time'?: string;
  'Location'?: string;
  'Dress Code'?: string;
  'Day Schedule'?: string;
}

export interface ActivityBook {
  'Book ID': string;
  'Activity ID': string;
  'Book Name': string;
  'Author': string;
  'Total Pages': string | number;
  'Added By User ID': string;
}

export interface ActivityLogEntry {
  'Log ID': string;
  'Activity ID': string;
  'User ID': string;
  'Participant ID': string;
  'Date/Time': string;
  'Book ID': string;
  'Chapter': string;
  'Pages Read': number;
  'Created Date': string;
}

export interface ActivityDetailBundle {
  activity: CommunityActivity;
  books: ActivityBook[];
}

// --- Exercise Marathon logging ---

export type ExerciseType = 'Running' | 'Cycling' | 'Walking' | 'Swimming';

export interface ExerciseLogEntry {
  'Log ID': string;
  'Activity ID': string;
  'User ID': string;
  'Participant ID': string;
  'Date/Time': string;
  'Exercise Type': ExerciseType;
  'Distance KM': number;
  'Created Date': string;
}

// --- Event RSVP ---

export type RsvpResponse = 'Yes' | 'No' | 'Not Sure';

export interface ActivityRsvp {
  'RSVP ID': string;
  'Activity ID': string;
  'User ID': string;
  'Participant ID': string;
  'Response': RsvpResponse;
  'Created Date': string;
  'Last Updated': string;
}

// --- Activity Stats (Admin "Book Reading — Shakha Contribution" section) ---

export interface ShakhaActivityStats {
  shakhaId: string;
  shakhaName: string;
  participants: number;
  books: number;
  pagesRead: number;
  entries: number;
}

export interface ActivityStatsBundle {
  activity: CommunityActivity;
  overall: {
    totalParticipants: number;
    totalBooks: number;
    totalPagesRead: number;
    totalEntries: number;
    totalShakhas: number;
  };
  byShakha: ShakhaActivityStats[];
}

// --- Post-Shakha Participation Reporting ---

// --- Participant Types (Shishu / Bal / Kishore / Tarun / Praudh / Jestha
// by default) live in the "Participant Types" Google Sheet, not in this
// file. Fetch them with useParticipantTypes() from lib/participation.ts —
// every screen renders whatever categories that returns, so a category
// added, renamed, or reordered on the sheet shows up everywhere with no
// code change. ParticipationReport / ParticipationComposition /
// ScheduleParticipationRow below use an index signature for the category
// counts (keyed by each type's 'Type Key') rather than fixed fields.

export interface ParticipantType {
  'Type Key': string;
  'Label': string;
  'Age Range Label': string;
  'Min Age': number | string;
  'Max Age': number | string;
  'Gender': string;
  'Display Order': number | string;
  'Active Status': string;
}

export interface ParticipationReport {
  'Report ID': string;
  'Schedule ID': string;
  'Shakha ID': string;
  'Shakha Name': string;
  'Date': string;
  'Total': number;
  'Submitted By User ID': string;
  'Submitted Date': string;
  // One entry per active Participant Type key, e.g. report['Shishu'].
  [typeKey: string]: string | number;
}

export interface WeeklyParticipation {
  scheduleId: string;
  shakhaId: string;
  shakhaName: string;
  date: string;
  total: number;
  cumulativeTotal: number;
}

// Keyed by each Participant Type's 'Type Key', e.g. composition['Shishu'].
export interface ParticipationComposition {
  [typeKey: string]: number;
}

export interface ParticipationStatsBundle {
  year: string;
  weekly: WeeklyParticipation[];
  cumulativeTotal: number;
  composition: ParticipationComposition;
}

export interface ShakhaParticipationTotal {
  shakhaId: string;
  shakhaName: string;
  total: number;
  reports: number;
}

export interface CountryParticipationStatsBundle extends ParticipationStatsBundle {
  byShakha: ShakhaParticipationTotal[];
}

// --- Admin Dashboard: Overview cards (one per Shakha) ---

export interface ShakhaOverviewCard {
  shakhaId: string;
  shakhaName: string;
  area: string;
  dayOfWeek: string;
  nextDate: string | null;
  nextStatus: string | null;
}

// --- Coordinator: "Record Shakha Numbers" — schedule dates joined with
// whatever participation report already exists for that date, so the
// coordinator can see and fill in both reported and un-reported dates. ---

export interface ScheduleParticipationRow {
  scheduleId: string;
  date: string;
  status: string;
  reported: boolean;
  Total: number;
  // One entry per active Participant Type key, e.g. row['Shishu'].
  [typeKey: string]: string | number | boolean;
}

// --- Participant-facing content (all defined in Sheet tabs, not in code) ---

export interface Announcement {
  id: string;
  message: string;
  linkUrl: string;
  linkLabel: string;
}

export interface UtilityLink {
  id: string;
  title: string;
  description: string;
  url: string;
  category: string;
}

export interface ShakhaPreview {
  shakha: Shakha;
  nextSchedule: ScheduleEntry | null;
  scheduleActivities: ScheduleActivity[];
}

export interface VisitRequestResult {
  requestId: string;
  shakhaName: string;
  sessionDate: string;
}

export interface ShakhaLeader {
  leaderId: string;
  shakhaId: string;
  role: string;
  name: string;
  contact: string;
}

// --- Admin Activity Stats (replaces the book-reading-only view) ---

export interface ActivityStatsListItem {
  activityId: string;
  activityName: string;
  type: string;
  description: string;
  startDate: string;
  endDate: string;
  status: 'Upcoming' | 'Ongoing' | 'Historical';
  shakhaId: string;
  shakhaName: string;
}

export interface StatsBreakdownRow {
  key: string;
  label: string;
  total: number;
  entries: number;
  participants: number;
}

export interface ActivityStatsDetailed {
  activity: {
    activityId: string;
    activityName: string;
    type: string;
    description: string;
    startDate: string;
    endDate: string;
  };
  valueLabel: string;
  overall: {
    totalValue: number;
    totalEntries: number;
    totalParticipants: number;
    totalShakhas: number;
  };
  byShakha: StatsBreakdownRow[];
  byArea: StatsBreakdownRow[];
  byParticipantType: StatsBreakdownRow[];
  byGender: StatsBreakdownRow[];
  byAgeBand: StatsBreakdownRow[];
  topParticipants: StatsBreakdownRow[];
}
// Add to lib/types.ts
export interface UpcomingSession {
  scheduleId: string; date: string; day: string; startTime: string; endTime: string;
  location: string; status: string; cancelReason: string; published: boolean;
}
export interface ShakhaLeaderInput { leaderId?: string; role: string; name: string; contact: string }
export interface ShakhaCard {
  shakhaId: string; name: string; area: string; city: string; address: string; venue: string;
  locationType: string; hallRoomDetails: string; mapLink: string; dayOfWeek: string;
  startTime: string; endTime: string; coordinatorName: string; coordinatorContact: string;
  activeStatus: string; frequencyWeeks: number; frequencyLabel: string; anchorDate: string;
  coordinators: { userId: string; name: string; email: string }[];
  leaders: (ShakhaLeaderInput & { leaderId: string })[];
  upcoming: UpcomingSession[];
}