import { describe, expect, it } from "vitest";
import { SQL, getTableColumns } from "drizzle-orm";
import {
  PgDialect,
  getTableConfig,
  type IndexedColumn,
} from "drizzle-orm/pg-core";
import {
  employers,
  filingKindEnum,
  filingStatusEnum,
  payrollRuns,
  payrollStatusEnum,
  placements,
  placementStatusEnum,
  reviews,
  statutoryFilings,
  users,
  vettingStatusEnum,
  workerRoleEnum,
  workers,
} from "../src/db/schema";

const pgDialect = new PgDialect();

function uniqueIndex(
  table: Parameters<typeof getTableConfig>[0],
  name: string,
): { unique: boolean; keys: string[] } | undefined {
  const idx = getTableConfig(table).indexes.find((i) => i.config.name === name);
  if (!idx) return undefined;
  return {
    unique: idx.config.unique,
    keys: idx.config.columns.map((column) =>
      column instanceof SQL
        ? pgDialect.sqlToQuery(column, "indexes").sql
        : (column as IndexedColumn).name ?? "",
    ),
  };
}

function checkConstraint(
  table: Parameters<typeof getTableConfig>[0],
  name: string,
): string | undefined {
  const check = getTableConfig(table).checks.find((c) => c.name === name);
  return check ? pgDialect.sqlToQuery(check.value, "indexes").sql : undefined;
}

describe("statutory enums", () => {
  it("covers every filing kind the platform must remit", () => {
    expect(filingKindEnum.enumValues).toEqual([
      "nssf",
      "nhif",
      "shif",
      "paye",
      "nita",
      "ahl",
    ]);
  });

  it("models vetting progress from unverified to background-cleared", () => {
    expect(vettingStatusEnum.enumValues).toEqual([
      "unverified",
      "id_verified",
      "references_checked",
      "background_cleared",
    ]);
  });

  it("keeps payroll, placement and filing statuses in sync with the schema", () => {
    expect(payrollStatusEnum.enumValues).toEqual(["pending", "sent", "failed"]);
    expect(placementStatusEnum.enumValues).toEqual(["active", "ended", "terminated"]);
    expect(filingStatusEnum.enumValues).toEqual([
      "pending",
      "submitted",
      "paid",
      "failed",
    ]);
    expect(workerRoleEnum.enumValues).toContain("house_help");
    expect(workerRoleEnum.enumValues).toContain("driver");
  });
});

describe("required columns", () => {
  it("never allows a null email or password hash on users", () => {
    const cols = getTableColumns(users);
    expect(cols.email.notNull).toBe(true);
    expect(cols.passwordHash.notNull).toBe(true);
    expect(cols.name.notNull).toBe(true);
  });

  it("requires the worker identity fields that vetting depends on", () => {
    const cols = getTableColumns(workers);
    expect(cols.fullName.notNull).toBe(true);
    expect(cols.nationalId.notNull).toBe(true);
    expect(cols.phone.notNull).toBe(true);
    expect(cols.role.notNull).toBe(true);
  });

  it("requires the payroll money fields and the owning placement", () => {
    const cols = getTableColumns(payrollRuns);
    expect(cols.placementId.notNull).toBe(true);
    expect(cols.period.notNull).toBe(true);
    expect(cols.grossKes.notNull).toBe(true);
    expect(cols.netKes.notNull).toBe(true);
  });

  it("requires both sides of a placement", () => {
    const cols = getTableColumns(placements);
    expect(cols.employerId.notNull).toBe(true);
    expect(cols.workerId.notNull).toBe(true);
  });
});

describe("sensible defaults", () => {
  it("starts a worker unverified and a payroll run pending", () => {
    expect(getTableColumns(workers).vetting.hasDefault).toBe(true);
    expect(getTableColumns(workers).vetting.default).toBe("unverified");
    expect(getTableColumns(payrollRuns).status.hasDefault).toBe(true);
    expect(getTableColumns(payrollRuns).status.default).toBe("pending");
  });
});

describe("uniqueness guarantees", () => {
  it("enforces case-insensitive unique emails", () => {
    expect(uniqueIndex(users, "users_email_lower_idx")).toEqual({
      unique: true,
      keys: ['lower("email")'],
    });
  });

  it("allows only one worker per national id", () => {
    expect(uniqueIndex(workers, "workers_national_id_idx")).toEqual({
      unique: true,
      keys: ["national_id"],
    });
  });

  it("allows only one payroll run per placement per month", () => {
    expect(
      uniqueIndex(payrollRuns, "payroll_runs_placement_period_idx"),
    ).toEqual({
      unique: true,
      keys: ["placement_id", "period"],
    });
  });

  it("allows only one filing per employer, kind and period", () => {
    expect(
      uniqueIndex(statutoryFilings, "statutory_filings_employer_kind_period_idx"),
    ).toEqual({
      unique: true,
      keys: ["employer_id", "kind", "period"],
    });
  });
});

describe("check constraints", () => {
  it("rejects review ratings outside the 1-5 range", () => {
    const sql = checkConstraint(reviews, "reviews_rating_range");
    expect(sql).toBeDefined();
    expect(sql).toMatch(/rating.*between 1 and 5/i);
  });

  it("requires a YYYY-MM period on payroll runs and filings", () => {
    for (const [table, name] of [
      [payrollRuns, "payroll_runs_period_format"],
      [statutoryFilings, "statutory_filings_period_format"],
    ] as const) {
      const sql = checkConstraint(table, name);
      expect(sql).toBeDefined();
      expect(sql).toMatch(/period.*\^\[0-9\]\{4\}/i);
    }
  });

  it("keeps placement pay positive and the end date after the start", () => {
    expect(
      checkConstraint(placements, "placements_monthly_pay_positive"),
    ).toMatch(/monthly_pay_kes.*> 0/i);
    const dates = checkConstraint(placements, "placements_dates_ordered");
    expect(dates).toMatch(/ended_on.*is null.*ended_on.*>=.*started_on/i);
  });

  it("keeps placement status and end date consistent", () => {
    expect(
      checkConstraint(placements, "placements_status_ended_on_consistent"),
    ).toBe(`("status" = 'active') = ("ended_on" is null)`);
  });

  it("rejects negative money amounts", () => {
    expect(
      checkConstraint(payrollRuns, "payroll_runs_gross_nonnegative"),
    ).toMatch(/gross_kes.*>= 0/i);
    expect(
      checkConstraint(statutoryFilings, "statutory_filings_total_nonnegative"),
    ).toMatch(/total_kes.*>= 0/i);
    for (const [name, column] of [
      ["payroll_runs_paye_nonnegative", "paye_kes"],
      ["payroll_runs_nssf_nonnegative", "nssf_kes"],
      ["payroll_runs_shif_nonnegative", "shif_kes"],
      ["payroll_runs_ahl_nonnegative", "ahl_kes"],
      ["payroll_runs_advance_nonnegative", "advance_kes"],
      ["payroll_runs_net_nonnegative", "net_kes"],
    ] as const) {
      expect(checkConstraint(payrollRuns, name)).toMatch(
        new RegExp(`${column}.*>= 0`, "i"),
      );
    }
  });

  it("keeps payroll net consistent with gross minus deductions", () => {
    expect(
      checkConstraint(payrollRuns, "payroll_runs_net_consistent"),
    ).toBe(
      '"net_kes" = "gross_kes" - "paye_kes" - "nssf_kes" - "shif_kes" - "ahl_kes" - "advance_kes"',
    );
  });

  it("rejects an empty M-Pesa receipt so only real receipts are stored", () => {
    expect(
      checkConstraint(payrollRuns, "payroll_runs_mpesa_receipt_not_empty"),
    ).toBe("\"mpesa_receipt\" is null or btrim(\"mpesa_receipt\") <> ''");
  });

  it("rejects an empty filing reference number so only real references are stored", () => {
    expect(
      checkConstraint(statutoryFilings, "statutory_filings_reference_number_not_empty"),
    ).toBe("\"reference_number\" is null or (\"reference_number\" ~ '^[^[:space:]]' and \"reference_number\" ~ '[^[:space:]]$')");
  });
});

describe("foreign key delete behaviour", () => {
  function onDeleteFor(
    table: Parameters<typeof getTableConfig>[0],
    column: unknown,
  ): string | undefined {
    return getTableConfig(table).foreignKeys.find(
      (fk) => fk.reference().columns[0] === column,
    )?.onDelete;
  }

  it("refuses to delete a worker who still has placements", () => {
    expect(onDeleteFor(placements, placements.workerId)).toBe("restrict");
  });

  it("cascades when an employer or placement is removed", () => {
    expect(onDeleteFor(placements, placements.employerId)).toBe("cascade");
    expect(onDeleteFor(payrollRuns, payrollRuns.placementId)).toBe("cascade");
    expect(onDeleteFor(statutoryFilings, statutoryFilings.employerId)).toBe(
      "cascade",
    );
    expect(onDeleteFor(employers, employers.primaryUserId)).toBe("cascade");
  });
});
describe("cross-table integrity", () => {
  function foreignKey(
    table: Parameters<typeof getTableConfig>[0],
    name: string,
  ) {
    const fk = getTableConfig(table).foreignKeys.find((f) => f.getName() === name);
    if (!fk) return undefined;
    const ref = fk.reference();
    return {
      columns: ref.columns.map((c) => c.name),
      foreignTable: getTableConfig(ref.foreignTable).name,
      foreignColumns: ref.foreignColumns.map((c) => c.name),
      onDelete: fk.onDelete,
    };
  }

  it("ties a review's worker to the worker on its placement", () => {
    expect(foreignKey(reviews, "reviews_placement_worker_fk")).toEqual({
      columns: ["placement_id", "worker_id"],
      foreignTable: "placements",
      foreignColumns: ["id", "worker_id"],
      onDelete: "cascade",
    });
    expect(uniqueIndex(placements, "placements_id_worker_idx")).toEqual({
      unique: true,
      keys: ["id", "worker_id"],
    });
  });

  it("only lets the placement's employer author its review", () => {
    expect(foreignKey(reviews, "reviews_placement_author_fk")).toEqual({
      columns: ["placement_id", "author_employer_id"],
      foreignTable: "placements",
      foreignColumns: ["id", "employer_id"],
      onDelete: "cascade",
    });
    expect(uniqueIndex(placements, "placements_id_employer_idx")).toEqual({
      unique: true,
      keys: ["id", "employer_id"],
    });
  });

  it("never lets one M-Pesa receipt settle two payroll runs", () => {
    expect(uniqueIndex(payrollRuns, "payroll_runs_mpesa_receipt_idx")).toEqual({
      unique: true,
      keys: ["mpesa_receipt"],
    });
  });
});
