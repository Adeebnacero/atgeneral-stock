export const CURRENCIES = [
  { code: "ZAR", label: "Rand (ZAR)" },
  { code: "USD", label: "US dollar (USD)" },
  { code: "EUR", label: "Euro (EUR)" },
  { code: "GBP", label: "British pound (GBP)" },
  { code: "CNY", label: "Chinese yuan (CNY)" },
  { code: "HKD", label: "Hong Kong dollar (HKD)" },
  { code: "AED", label: "UAE dirham (AED)" },
  { code: "INR", label: "Indian rupee (INR)" },
  { code: "JPY", label: "Japanese yen (JPY)" },
  { code: "AUD", label: "Australian dollar (AUD)" },
] as const;

export const COUNTRIES = [
  "South Africa", "China", "Hong Kong", "United States", "United Kingdom", "Germany", "Italy", "France",
  "Netherlands", "Taiwan", "Japan", "South Korea", "India", "Turkey", "United Arab Emirates", "Vietnam",
  "Thailand", "Australia", "Botswana", "Eswatini", "Lesotho", "Namibia",
];

/** Southern African Customs Union members: no 10% uplift when SARS works out import VAT. */
const SACU = ["botswana", "eswatini", "swaziland", "lesotho", "namibia"];
export function isSacu(country: string): boolean {
  return SACU.includes(country.trim().toLowerCase());
}
