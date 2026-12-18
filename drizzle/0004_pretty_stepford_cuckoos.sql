ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_paye_nonnegative" CHECK ("payroll_runs"."paye_kes" >= 0);--> statement-breakpoint
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_nssf_nonnegative" CHECK ("payroll_runs"."nssf_kes" >= 0);--> statement-breakpoint
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_shif_nonnegative" CHECK ("payroll_runs"."shif_kes" >= 0);--> statement-breakpoint
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_ahl_nonnegative" CHECK ("payroll_runs"."ahl_kes" >= 0);--> statement-breakpoint
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_advance_nonnegative" CHECK ("payroll_runs"."advance_kes" >= 0);--> statement-breakpoint
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_net_nonnegative" CHECK ("payroll_runs"."net_kes" >= 0);--> statement-breakpoint
ALTER TABLE "payroll_runs" ADD CONSTRAINT "payroll_runs_net_consistent" CHECK ("payroll_runs"."net_kes" = "payroll_runs"."gross_kes" - "payroll_runs"."paye_kes" - "payroll_runs"."nssf_kes" - "payroll_runs"."shif_kes" - "payroll_runs"."ahl_kes" - "payroll_runs"."advance_kes");