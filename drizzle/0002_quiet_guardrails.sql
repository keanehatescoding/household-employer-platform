ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_period_format" CHECK ("payroll_runs"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');--> statement-breakpoint
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_gross_nonnegative" CHECK ("payroll_runs"."gross_kes" >= 0);--> statement-breakpoint
ALTER TABLE "placements" ADD CONSTRAINT "placements_monthly_pay_positive" CHECK ("placements"."monthly_pay_kes" > 0);--> statement-breakpoint
ALTER TABLE "placements" ADD CONSTRAINT "placements_dates_ordered" CHECK ("placements"."ended_on" is null or "placements"."ended_on" >= "placements"."started_on");--> statement-breakpoint
ALTER TABLE "statutory_filings" ADD CONSTRAINT "statutory_filings_period_format" CHECK ("statutory_filings"."period" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$');--> statement-breakpoint
ALTER TABLE "statutory_filings" ADD CONSTRAINT "statutory_filings_total_nonnegative" CHECK ("statutory_filings"."total_kes" >= 0);
