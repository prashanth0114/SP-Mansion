/** Calendar dates are plain `YYYY-MM-DD` strings, so a time zone can never shift them. */
export type ISODate = string;

export type Room = {
  id: string;
  number: string;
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

export type IdType = 'college' | 'work' | 'government';
export type DocKind = IdType | 'other';
export type TenantDoc = StoredFile & { kind: DocKind };

export type Tenant = {
  id: string;
  name: string;
  phone: string;
  bed: string;
  roomId: string;
  idType: IdType;
  organisation: string;
  emergencyPhone: string;
  notes: string;
  photo: StoredFile | null;
  documents: TenantDoc[];
  rent: number;
  /** Deposit agreed with the tenant. */
  advance: number;
  /** Deposit currently held: received, less refunded and deducted. */
  advanceHeld: number;
  joinDate: ISODate;
  vacatedDate: ISODate | null;
  status: 'active' | 'vacated';
  /** Day of the month rent renews. Kept apart from nextDue so the 31st survives February. */
  dueDay: number;
  /** Due date of the earliest rent that is not fully paid. */
  nextDue: ISODate;
  /** Part payment already received toward nextDue. */
  rentCredit: number;
  /** Unpaid electricity share. */
  ebDue: number;
  reminders: boolean;
};

export type PaymentType = 'rent' | 'eb' | 'advance' | 'refund' | 'deduction' | 'other';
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

export type Settings = {
  propertyName: string;
  ebRate: number;
  remindDaysBefore: number;
  remindHour: number;
};

export type Member = { email: string; role: 'owner' | 'manager' };
