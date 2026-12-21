CREATE UNIQUE INDEX "placements_id_worker_idx" ON "placements" USING btree ("id","worker_id");--> statement-breakpoint
CREATE UNIQUE INDEX "placements_id_employer_idx" ON "placements" USING btree ("id","employer_id");--> statement-breakpoint
CREATE UNIQUE INDEX "payroll_runs_mpesa_receipt_idx" ON "payroll_runs" USING btree ("mpesa_receipt");--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_placement_worker_fk" FOREIGN KEY ("placement_id","worker_id") REFERENCES "public"."placements"("id","worker_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_placement_author_fk" FOREIGN KEY ("placement_id","author_employer_id") REFERENCES "public"."placements"("id","employer_id") ON DELETE cascade ON UPDATE no action;
