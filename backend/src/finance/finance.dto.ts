import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsISO8601,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { Nullable } from '../common/day';

export const TRANSACTION_KINDS = ['expense', 'income', 'transfer'] as const;
export type TransactionKind = (typeof TRANSACTION_KINDS)[number];
export const CATEGORY_KINDS = ['expense', 'income'] as const;

/** Up to 999 crore, with paise. */
const MAX_AMOUNT = 9_999_999_999.99;

export class UpdateFinanceSettingsDto {
  @IsOptional() @Matches(/^[A-Z]{3}$/, { message: 'Currency must be a three-letter code such as INR' })
  currency?: string;

  @IsOptional() @Matches(/^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/, { message: 'Number format must be a language tag such as en-IN' })
  locale?: string;

  /** The day a month starts, 1 to 28, or 0 for salary day: the last working day of the month. */
  @IsOptional() @IsInt() @Min(0) @Max(28)
  monthStartDay?: number;
}

export class SaveAccountTypeDto {
  @IsString() @MinLength(1) @MaxLength(40)
  name: string;

  @IsOptional() @IsString() @MaxLength(30)
  icon?: string;

  @IsOptional() @IsBoolean()
  available?: boolean;

  /** A credit card: a balance below zero is money owed, paid off by a transfer. */
  @IsOptional() @IsBoolean()
  credit?: boolean;
}

export class SaveAccountDto {
  @IsString() @MinLength(1) @MaxLength(60)
  name: string;

  @IsString()
  typeId: string;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(-MAX_AMOUNT) @Max(MAX_AMOUNT)
  openingBalance?: number;

  @IsOptional() @IsString() @MaxLength(20)
  color?: string;

  /** A savings goal: the amount to reach, what it is for, and by when. */
  @IsOptional() @Nullable() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  goalAmount?: number | null;

  @IsOptional() @IsString() @MaxLength(60)
  goalName?: string;

  @IsOptional() @Nullable() @IsISO8601({ strict: true })
  goalDate?: string | null;
}

export class SaveCategoryDto {
  @IsIn(CATEGORY_KINDS)
  kind: 'expense' | 'income';

  @IsString() @MinLength(1) @MaxLength(40)
  name: string;

  @IsOptional() @Nullable() @IsString()
  parentId?: string | null;

  @IsOptional() @IsString() @MaxLength(30)
  icon?: string;

  @IsOptional() @IsString() @MaxLength(20)
  color?: string;
}

export class OrderDto {
  @IsArray() @ArrayMaxSize(500) @IsString({ each: true })
  ids: string[];
}

export class SaveBudgetDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  amount: number;
}

export class SaveTransactionDto {
  @IsISO8601({ strict: true })
  date: string;

  @IsIn(TRANSACTION_KINDS)
  kind: TransactionKind;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  amount: number;

  @IsString()
  accountId: string;

  /** Only for a transfer: where the money went. */
  @IsOptional() @Nullable() @IsString()
  toAccountId?: string | null;

  /** Not for a transfer. Optional otherwise, for something not sorted yet. */
  @IsOptional() @Nullable() @IsString()
  categoryId?: string | null;

  @IsOptional() @IsString() @MaxLength(120)
  payee?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;

  @IsOptional() @IsArray() @ArrayMaxSize(10) @IsString({ each: true }) @MaxLength(30, { each: true })
  tags?: string[];

  /** Only when adding spending: part of it was for someone else, who owes it back. */
  @IsOptional() @IsString() @MinLength(1) @MaxLength(60)
  splitName?: string;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  splitAmount?: number;

  /** Only when adding income: it is someone paying back money they owe, so it repays that debt. */
  @IsOptional() @IsString()
  repaysDebtId?: string;
}

/** Filters for the transaction list. Dates are inclusive. */
export class TransactionQueryDto {
  @IsOptional() @IsISO8601({ strict: true })
  from?: string;

  @IsOptional() @IsISO8601({ strict: true })
  to?: string;

  @IsOptional() @IsString()
  accountId?: string;

  /** Includes the category's subcategories. */
  @IsOptional() @IsString()
  categoryId?: string;

  @IsOptional() @IsIn(TRANSACTION_KINDS)
  kind?: TransactionKind;

  @IsOptional() @IsString() @MaxLength(30)
  tag?: string;

  /** Searches the payee and the note. */
  @IsOptional() @IsString() @MaxLength(80)
  q?: string;
}

export class SummaryQueryDto {
  @IsISO8601({ strict: true })
  from: string;

  @IsISO8601({ strict: true })
  to: string;
}

export const DEBT_DIRECTIONS = ['owe', 'owed'] as const;

export class SaveDebtDto {
  @IsIn(DEBT_DIRECTIONS)
  direction: 'owe' | 'owed';

  @IsString() @MinLength(1) @MaxLength(60)
  name: string;

  @IsOptional() @IsString() @MaxLength(80)
  counterparty?: string;

  /** What was already outstanding, without money moving through an account now. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT)
  openingAmount?: number;

  /** The full amount first borrowed or lent, for one that began before it was added here. */
  @IsOptional() @Nullable() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  originalAmount?: number | null;

  @IsOptional() @Nullable() @IsNumber({ maxDecimalPlaces: 3 }) @Min(0) @Max(100)
  interestRate?: number | null;

  @IsOptional() @Nullable() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  emiAmount?: number | null;

  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(28)
  emiDay?: number | null;

  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(600)
  tenureMonths?: number | null;

  @IsISO8601({ strict: true })
  startDate: string;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;

  /** When it must be repaid by, such as the date a pledged item has to be taken back. */
  @IsOptional() @Nullable() @IsISO8601({ strict: true })
  dueDate?: string | null;

  /** The debt this is one item of, such as one piece of jewellery in a pledge. */
  @IsOptional() @Nullable() @IsString()
  parentId?: string | null;

  /** Only when adding: money that moved through an account at the start, such as a loan paid into the bank. */
  @IsOptional() @IsString()
  startAccountId?: string;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  startAmount?: number;
}

export class DebtEntryDto {
  /** "pay" repays it; "more" borrows or lends more. */
  @IsIn(['pay', 'more'])
  type: 'pay' | 'more';

  @IsISO8601({ strict: true })
  date: string;

  @IsString()
  accountId: string;

  /** The principal: what changes how much is left. Can be 0 for a payment that is all interest. */
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT)
  amount: number;

  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT)
  interest?: number;

  @IsOptional() @IsString()
  interestCategoryId?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;
}

export class SetClosedDto {
  @IsBoolean()
  closed: boolean;
}

export class SaveBillDto {
  @IsString() @MinLength(1) @MaxLength(60)
  name: string;

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  amount: number;

  /** 1 to 31. In a shorter month a bill due on the 31st falls on the last day. */
  @IsInt() @Min(1) @Max(31)
  dueDay: number;

  /** For a bill that repeats every so many days (7 for weekly) rather than monthly. Needs startDate. */
  @IsOptional() @Nullable() @IsInt() @Min(1) @Max(366)
  everyDays?: number | null;

  /** The first day a repeating bill falls due; later ones follow every everyDays days. */
  @IsOptional() @Nullable() @IsISO8601({ strict: true })
  startDate?: string | null;

  @IsOptional() @Nullable() @IsString()
  accountId?: string | null;

  @IsOptional() @Nullable() @IsString()
  categoryId?: string | null;

  /** The debt this is the instalment of, so paying it repays the debt. */
  @IsOptional() @Nullable() @IsString()
  debtId?: string | null;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;

  @IsOptional() @IsBoolean()
  active?: boolean;
}

export class PayBillDto {
  @IsISO8601({ strict: true })
  date: string;

  @IsString()
  accountId: string;

  /** What was paid. For a debt's instalment, the principal part. */
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT)
  amount: number;

  /** For a debt's instalment: the interest part, counted as spending. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(MAX_AMOUNT)
  interest?: number;

  @IsOptional() @IsString()
  interestCategoryId?: string;
}

export class BalanceCheckDto {
  /** What the bank, wallet or purse really holds. */
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(-MAX_AMOUNT) @Max(MAX_AMOUNT)
  balance: number;

  @IsISO8601({ strict: true })
  date: string;
}

export class ImportRowDto {
  @IsISO8601({ strict: true })
  date: string;

  @IsIn(['expense', 'income'])
  kind: 'expense' | 'income';

  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(MAX_AMOUNT)
  amount: number;

  @IsOptional() @IsString() @MaxLength(120)
  payee?: string;

  /** A category name. A missing one is made. */
  @IsOptional() @IsString() @MaxLength(40)
  category?: string;

  /** An account name. A missing one is made. */
  @IsOptional() @IsString() @MaxLength(60)
  account?: string;

  @IsOptional() @IsString() @MaxLength(1000)
  note?: string;
}

export class ImportDto {
  @IsArray() @ArrayMaxSize(5000) @ValidateNested({ each: true }) @Type(() => ImportRowDto)
  rows: ImportRowDto[];

  /** Used for rows with no account. */
  @IsOptional() @IsString()
  defaultAccountId?: string;
}
