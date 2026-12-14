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
} from 'class-validator';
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
