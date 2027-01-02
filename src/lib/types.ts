/** Calendar dates are plain `YYYY-MM-DD` strings, so a time zone can never shift them. */
export type ISODate = string;

export type RoomKind = 'room' | 'shop' | 'house' | 'other';

export type Room = {
  id: string;
  /** Missing on rooms saved before shops and houses were added. */
  kind?: RoomKind;
  /** Room number, or the name of a shop or house. */
  number: string;
  /** Missing on rooms saved before there could be several buildings: those are in 'main'. */
  buildingId?: string;
  floor: number;
  capacity: number;
  defaultRent: number;
  ebMeterNo: string;
  /** Last recorded meter value, in units (kWh). */
  lastReading: number;
  lastReadingDate: ISODate;
  notes: string;
};

export type StoredFile = {
  id: string;
  name: string;
  /** Path in Firebase Storage. */
  path: string;
  contentType: string;
};

export type IdType = 'college' | 'work';
/** 'government' is the Aadhaar card. 'other' is only on older records. */
export type DocKind = IdType | 'government' | 'other';
export type TenantDoc = StoredFile & { kind: DocKind };

export type Tenant = {
  id: string;
  name: string;
  phone: string;
  bed: string;
  roomId: string;
  idType: IdType;
  organisation: string;
  /** Missing on older records. */
  emergencyName?: string;
  emergencyPhone: string;
  notes: string;
  photo: StoredFile | null;
  documents: TenantDoc[];
  rent: number;
  /** Deposit agreed with the tenant. */
  advance: number;
  /** Deposit currently held: received, less refunded and deducted. */
  advanceHeld: number;
  /** One-time maintenance charge agreed on joining. */
  maintenance: number;
  /** Maintenance still unpaid. */
  maintenanceDue: number;
  joinDate: ISODate;
  vacatedDate: ISODate | null;
  status: 'active' | 'vacated';
  /** First day of their first full month; from the next 1st, rent follows calendar months. See cycle.ts. */
  cycleStart: ISODate;
  /** Due date of the earliest rent that is not fully paid. */
  nextDue: ISODate;
  /** Part payment already received toward nextDue. */
  rentCredit: number;
  /** Unpaid electricity share. */
  ebDue: number;
  reminders: boolean;
};

export type PaymentType = 'rent' | 'eb' | 'advance' | 'maintenance' | 'refund' | 'deduction' | 'other';
export type PayMethod = 'upi' | 'cash' | 'bank';

export type Payment = {
  id: string;
  tenantId: string;
  tenantName: string;
  roomNumber: string;
  type: PaymentType;
  amount: number;
  date: ISODate;
  method: PayMethod;
  note: string;
  /** Rent only: how this payment moved the tenant's ledger, so it can be undone exactly. */
  monthsCovered: number;
  creditChange: number;
  /** Rent only, missing on older payments: the due date it was paid against, and the months in words. */
  dueBefore?: ISODate;
  rentFor?: string;
  /** Name printed on the receipt, kept so that renaming the mansion does not change old receipts. */
  issuer?: string;
  createdAt: number;
};

export type ExpenseCategory =
  | 'electricity' | 'water' | 'salary' | 'repairs' | 'cleaning' | 'internet' | 'tax' | 'other';

export type Expense = {
  id: string;
  category: ExpenseCategory;
  amount: number;
  date: ISODate;
  note: string;
  createdAt: number;
};

export type Reading = {
  id: string;
  roomId: string;
  roomNumber: string;
  date: ISODate;
  previous: number;
  previousDate: ISODate;
  current: number;
  units: number;
  rate: number;
  amount: number;
  /** tenantId -> rupees */
  shares: Record<string, number>;
  createdAt: number;
};

/** The mansion's own building always has the id 'main'. */
export type Building = { id: string; name: string };

export type Settings = {
  /** The mansion's name, used on receipts and in messages. */
  propertyName: string;
  buildings: Building[];
  ebRate: number;
  remindDaysBefore: number;
  remindHour: number;
};

export type Role = 'owner' | 'coowner' | 'manager' | 'staff' | 'blocked';
export type Member = { email: string; role: Role; name?: string };
