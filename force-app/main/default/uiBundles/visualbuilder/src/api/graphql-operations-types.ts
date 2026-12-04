/**
 * Portable types for the standard Account operations used by this app.
 * Keep this file limited to those operations and their input helpers.
 * Org introspection can include private custom metadata; do not commit it.
 */
export type Maybe<T> = T | null;

export type InputMaybe<T> = Maybe<T>;

export type Exact<T extends { [key: string]: unknown }> = { [K in keyof T]: T[K] };

export type Scalars = {
	ID: { input: string; output: string };
	String: { input: string; output: string };
	Boolean: { input: boolean; output: boolean };
	Int: { input: number; output: number };
	Float: { input: number; output: number };
	Base64: { input: string; output: string };
	Currency: { input: number | string; output: number };
	Date: { input: string; output: string };
	DateTime: { input: string; output: string };
	Double: { input: number | string; output: number };
	Email: { input: string; output: string };
	/** Can be set to an ID or a Reference to the result of another mutation operation. */
	IdOrRef: { input: string; output: string };
	Latitude: { input: number | string; output: number };
	/** A 64-bit signed integer */
	Long: { input: number; output: number };
	LongTextArea: { input: string; output: string };
	Longitude: { input: number | string; output: number };
	MultiPicklist: { input: string; output: string };
	Percent: { input: number | string; output: number };
	PhoneNumber: { input: string; output: string };
	Picklist: { input: string; output: string };
	RichTextArea: { input: string; output: string };
	TextArea: { input: string; output: string };
	Time: { input: string; output: string };
	Url: { input: string; output: string };
};

export type Account_Filter = {
  Name?: InputMaybe<StringOperators>;
  Phone?: InputMaybe<StringOperators>;
  Industry?: InputMaybe<PicklistOperators>;
  Type?: InputMaybe<PicklistOperators>;
  AnnualRevenue?: InputMaybe<CurrencyOperators>;
  CreatedDate?: InputMaybe<DateTimeOperators>;
  LastModifiedDate?: InputMaybe<DateTimeOperators>;
  and?: InputMaybe<Array<InputMaybe<Account_Filter>>>;
  not?: InputMaybe<Account_Filter>;
  or?: InputMaybe<Array<InputMaybe<Account_Filter>>>;
};

export type Account_OrderBy = {
  Name?: InputMaybe<OrderByClause>;
  AnnualRevenue?: InputMaybe<OrderByClause>;
  Industry?: InputMaybe<OrderByClause>;
  CreatedDate?: InputMaybe<OrderByClause>;
};

export type CurrencyOperators = {
	eq?: InputMaybe<Scalars["Currency"]["input"]>;
	gt?: InputMaybe<Scalars["Currency"]["input"]>;
	gte?: InputMaybe<Scalars["Currency"]["input"]>;
	in?: InputMaybe<Array<InputMaybe<Scalars["Currency"]["input"]>>>;
	lt?: InputMaybe<Scalars["Currency"]["input"]>;
	lte?: InputMaybe<Scalars["Currency"]["input"]>;
	ne?: InputMaybe<Scalars["Currency"]["input"]>;
	nin?: InputMaybe<Array<InputMaybe<Scalars["Currency"]["input"]>>>;
};

export type DateFunctionInput = {
	convertTimezoneValue?: InputMaybe<LongOperators>;
	value?: InputMaybe<LongOperators>;
};

export enum DateLiteral {
	Last_90Days = "LAST_90_DAYS",
	LastFiscalQuarter = "LAST_FISCAL_QUARTER",
	LastFiscalYear = "LAST_FISCAL_YEAR",
	LastMonth = "LAST_MONTH",
	LastQuarter = "LAST_QUARTER",
	LastWeek = "LAST_WEEK",
	LastYear = "LAST_YEAR",
	Next_90Days = "NEXT_90_DAYS",
	NextFiscalQuarter = "NEXT_FISCAL_QUARTER",
	NextFiscalYear = "NEXT_FISCAL_YEAR",
	NextMonth = "NEXT_MONTH",
	NextQuarter = "NEXT_QUARTER",
	NextWeek = "NEXT_WEEK",
	NextYear = "NEXT_YEAR",
	ThisFiscalQuarter = "THIS_FISCAL_QUARTER",
	ThisFiscalYear = "THIS_FISCAL_YEAR",
	ThisMonth = "THIS_MONTH",
	ThisQuarter = "THIS_QUARTER",
	ThisWeek = "THIS_WEEK",
	ThisYear = "THIS_YEAR",
	Today = "TODAY",
	Tomorrow = "TOMORROW",
	Yesterday = "YESTERDAY",
}

export type DatePrimitiveOperators = {
	eq?: InputMaybe<Scalars["Date"]["input"]>;
	gt?: InputMaybe<Scalars["Date"]["input"]>;
	gte?: InputMaybe<Scalars["Date"]["input"]>;
	in?: InputMaybe<Array<InputMaybe<Scalars["Date"]["input"]>>>;
	lt?: InputMaybe<Scalars["Date"]["input"]>;
	lte?: InputMaybe<Scalars["Date"]["input"]>;
	ne?: InputMaybe<Scalars["Date"]["input"]>;
	nin?: InputMaybe<Array<InputMaybe<Scalars["Date"]["input"]>>>;
};

export type DateRange = {
	last_n_days?: InputMaybe<Scalars["Int"]["input"]>;
	last_n_fiscal_quarters?: InputMaybe<Scalars["Int"]["input"]>;
	last_n_fiscal_years?: InputMaybe<Scalars["Int"]["input"]>;
	last_n_months?: InputMaybe<Scalars["Int"]["input"]>;
	last_n_quarters?: InputMaybe<Scalars["Int"]["input"]>;
	last_n_weeks?: InputMaybe<Scalars["Int"]["input"]>;
	last_n_years?: InputMaybe<Scalars["Int"]["input"]>;
	n_days_ago?: InputMaybe<Scalars["Int"]["input"]>;
	n_fiscal_quarters_ago?: InputMaybe<Scalars["Int"]["input"]>;
	n_fiscal_years_ago?: InputMaybe<Scalars["Int"]["input"]>;
	n_months_ago?: InputMaybe<Scalars["Int"]["input"]>;
	n_quarters_ago?: InputMaybe<Scalars["Int"]["input"]>;
	n_weeks_ago?: InputMaybe<Scalars["Int"]["input"]>;
	n_years_ago?: InputMaybe<Scalars["Int"]["input"]>;
	next_n_days?: InputMaybe<Scalars["Int"]["input"]>;
	next_n_fiscal_quarters?: InputMaybe<Scalars["Int"]["input"]>;
	next_n_fiscal_years?: InputMaybe<Scalars["Int"]["input"]>;
	next_n_months?: InputMaybe<Scalars["Int"]["input"]>;
	next_n_quarters?: InputMaybe<Scalars["Int"]["input"]>;
	next_n_weeks?: InputMaybe<Scalars["Int"]["input"]>;
	next_n_years?: InputMaybe<Scalars["Int"]["input"]>;
};

export type DateTimeFunctionInput = {
	convertTimezoneValue?: InputMaybe<DatePrimitiveOperators>;
	value?: InputMaybe<DatePrimitiveOperators>;
};

export type DateTimeInput = {
	literal?: InputMaybe<DateLiteral>;
	range?: InputMaybe<DateRange>;
	value?: InputMaybe<Scalars["DateTime"]["input"]>;
};

export type DateTimeOperators = {
	CALENDAR_MONTH?: InputMaybe<DateFunctionInput>;
	CALENDAR_QUARTER?: InputMaybe<DateFunctionInput>;
	CALENDAR_YEAR?: InputMaybe<DateFunctionInput>;
	DAY_IN_MONTH?: InputMaybe<DateFunctionInput>;
	DAY_IN_WEEK?: InputMaybe<DateFunctionInput>;
	DAY_IN_YEAR?: InputMaybe<DateFunctionInput>;
	DAY_ONLY?: InputMaybe<DateTimeFunctionInput>;
	FISCAL_MONTH?: InputMaybe<DateFunctionInput>;
	FISCAL_QUARTER?: InputMaybe<DateFunctionInput>;
	FISCAL_YEAR?: InputMaybe<DateFunctionInput>;
	HOUR_IN_DAY?: InputMaybe<DateFunctionInput>;
	WEEK_IN_MONTH?: InputMaybe<DateFunctionInput>;
	WEEK_IN_YEAR?: InputMaybe<DateFunctionInput>;
	eq?: InputMaybe<DateTimeInput>;
	gt?: InputMaybe<DateTimeInput>;
	gte?: InputMaybe<DateTimeInput>;
	in?: InputMaybe<Array<InputMaybe<DateTimeInput>>>;
	lt?: InputMaybe<DateTimeInput>;
	lte?: InputMaybe<DateTimeInput>;
	ne?: InputMaybe<DateTimeInput>;
	nin?: InputMaybe<Array<InputMaybe<DateTimeInput>>>;
};

export type LongOperators = {
	eq?: InputMaybe<Scalars["Long"]["input"]>;
	gt?: InputMaybe<Scalars["Long"]["input"]>;
	gte?: InputMaybe<Scalars["Long"]["input"]>;
	in?: InputMaybe<Array<InputMaybe<Scalars["Long"]["input"]>>>;
	lt?: InputMaybe<Scalars["Long"]["input"]>;
	lte?: InputMaybe<Scalars["Long"]["input"]>;
	ne?: InputMaybe<Scalars["Long"]["input"]>;
	nin?: InputMaybe<Array<InputMaybe<Scalars["Long"]["input"]>>>;
};

export enum NullOrder {
	First = "FIRST",
	Last = "LAST",
}

export type OrderByClause = {
	nulls?: InputMaybe<NullOrder>;
	order?: InputMaybe<ResultOrder>;
};

export type PicklistOperators = {
	eq?: InputMaybe<Scalars["Picklist"]["input"]>;
	gt?: InputMaybe<Scalars["Picklist"]["input"]>;
	gte?: InputMaybe<Scalars["Picklist"]["input"]>;
	in?: InputMaybe<Array<InputMaybe<Scalars["Picklist"]["input"]>>>;
	like?: InputMaybe<Scalars["Picklist"]["input"]>;
	lt?: InputMaybe<Scalars["Picklist"]["input"]>;
	lte?: InputMaybe<Scalars["Picklist"]["input"]>;
	ne?: InputMaybe<Scalars["Picklist"]["input"]>;
	nin?: InputMaybe<Array<InputMaybe<Scalars["Picklist"]["input"]>>>;
};

export enum ResultOrder {
	Asc = "ASC",
	Desc = "DESC",
}

export type StringOperators = {
	eq?: InputMaybe<Scalars["String"]["input"]>;
	gt?: InputMaybe<Scalars["String"]["input"]>;
	gte?: InputMaybe<Scalars["String"]["input"]>;
	in?: InputMaybe<Array<InputMaybe<Scalars["String"]["input"]>>>;
	like?: InputMaybe<Scalars["String"]["input"]>;
	lt?: InputMaybe<Scalars["String"]["input"]>;
	lte?: InputMaybe<Scalars["String"]["input"]>;
	ne?: InputMaybe<Scalars["String"]["input"]>;
	nin?: InputMaybe<Array<InputMaybe<Scalars["String"]["input"]>>>;
};

export type DistinctAccountIndustriesQueryVariables = Exact<{ [key: string]: never }>;

export type DistinctAccountIndustriesQuery = {
	uiapi: {
		aggregate: {
			Account?: {
				edges?: Array<{
					node?: {
						aggregate?: {
							Industry?: {
								value?: string | null;
								displayValue?: string | null;
								label?: string | null;
							} | null;
						} | null;
					} | null;
				} | null> | null;
			} | null;
		};
	};
};

export type DistinctAccountTypesQueryVariables = Exact<{ [key: string]: never }>;

export type DistinctAccountTypesQuery = {
	uiapi: {
		aggregate: {
			Account?: {
				edges?: Array<{
					node?: {
						aggregate?: {
							Type?: {
								value?: string | null;
								displayValue?: string | null;
								label?: string | null;
							} | null;
						} | null;
					} | null;
				} | null> | null;
			} | null;
		};
	};
};

export type GetAccountDetailQueryVariables = Exact<{
	id: Scalars["ID"]["input"];
}>;

export type GetAccountDetailQuery = {
	uiapi: {
		query: {
			Account?: {
				edges?: Array<{
					node?: {
						Id: string;
						Name?: { value?: string | null; displayValue?: string | null } | null;
						Owner?: {
							Name?: { value?: string | null; displayValue?: string | null } | null;
						} | null;
						Phone?: { value?: string | null; displayValue?: string | null } | null;
						Fax?: { value?: string | null; displayValue?: string | null } | null;
						Parent?: {
							Name?: { value?: string | null; displayValue?: string | null } | null;
						} | null;
						Website?: { value?: string | null; displayValue?: string | null } | null;
						Type?: { value?: string | null; displayValue?: string | null } | null;
						NumberOfEmployees?: { value?: number | null; displayValue?: string | null } | null;
						Industry?: { value?: string | null; displayValue?: string | null } | null;
						AnnualRevenue?: { value?: number | null; displayValue?: string | null } | null;
						Description?: { value?: string | null; displayValue?: string | null } | null;
						BillingStreet?: { value?: string | null; displayValue?: string | null } | null;
						BillingCity?: { value?: string | null; displayValue?: string | null } | null;
						BillingState?: { value?: string | null; displayValue?: string | null } | null;
						BillingPostalCode?: { value?: string | null; displayValue?: string | null } | null;
						BillingCountry?: { value?: string | null; displayValue?: string | null } | null;
						ShippingStreet?: { value?: string | null; displayValue?: string | null } | null;
						ShippingCity?: { value?: string | null; displayValue?: string | null } | null;
						ShippingState?: { value?: string | null; displayValue?: string | null } | null;
						ShippingPostalCode?: { value?: string | null; displayValue?: string | null } | null;
						ShippingCountry?: { value?: string | null; displayValue?: string | null } | null;
						CreatedBy?: {
							Name?: { value?: string | null; displayValue?: string | null } | null;
						} | null;
						CreatedDate?: { value?: string | null; displayValue?: string | null } | null;
						LastModifiedBy?: {
							Name?: { value?: string | null; displayValue?: string | null } | null;
						} | null;
						LastModifiedDate?: { value?: string | null; displayValue?: string | null } | null;
					} | null;
				} | null> | null;
			} | null;
		};
	};
};

export type SearchAccountsQueryVariables = Exact<{
	first?: InputMaybe<Scalars["Int"]["input"]>;
	after?: InputMaybe<Scalars["String"]["input"]>;
	where?: InputMaybe<Account_Filter>;
	orderBy?: InputMaybe<Account_OrderBy>;
}>;

export type SearchAccountsQuery = {
	uiapi: {
		query: {
			Account?: {
				totalCount: number;
				edges?: Array<{
					node?: {
						Id: string;
						Name?: { value?: string | null; displayValue?: string | null } | null;
						Industry?: { value?: string | null; displayValue?: string | null } | null;
						Type?: { value?: string | null; displayValue?: string | null } | null;
						Phone?: { value?: string | null; displayValue?: string | null } | null;
						Owner?: {
							Name?: { value?: string | null; displayValue?: string | null } | null;
						} | null;
						AnnualRevenue?: { value?: number | null; displayValue?: string | null } | null;
					} | null;
				} | null> | null;
				pageInfo: {
					hasNextPage: boolean;
					hasPreviousPage: boolean;
					endCursor?: string | null;
					startCursor?: string | null;
				};
			} | null;
		};
	};
};
