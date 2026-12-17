"use client";
import { CircleCheck, Download, FileSpreadsheet, Upload } from "lucide-react";
import Link from "next/link";
import Papa from "papaparse";
import { useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { FacetFilter, FormRow, SimpleSelect } from "@/components/cmdb/controls";
import { IPV4 } from "@/components/cmdb/ci-form";
import { EmptyState, Resource } from "@/components/cmdb/states";
import { Stepper } from "@/components/cmdb/stepper";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useCiFilter } from "@/hooks/use-ci-filter";
import { usePermissions } from "@/hooks/use-permissions";
import { useUrlState } from "@/hooks/use-url-state";
import { runAction } from "@/lib/actions";
import { createCis, sleep, type CiInput } from "@/lib/api";
import { downloadFile } from "@/lib/export";
import { humanize } from "@/lib/format";
import { cn } from "@/lib/utils";
import { useSession } from "@/stores/session";
import { CI_STATUSES, ENVIRONMENTS, type CI, type Database } from "@/types";
import { exportCis } from "./ci-explorer";

const KEYS = ["cis", "ciTypes", "users"] as const;
type Data = Pick<Database, (typeof KEYS)[number]>;
type RawRow = Record<string, string>;
const FIELDS = ["name", "type", "status", "environment", "owner", "location", "ipAddress"] as const;
type Field = (typeof FIELDS)[number];
const REQUIRED: readonly Field[] = ["name", "type"];
const SAMPLE = `Hostname,CI Type,State,Env,Responsible,Site,IP
pnh-srv-101,Physical Server,Active,Prod,Sokha Chan,Phnom Penh DC1,10.10.8.11
pnh-srv-102,Physical Server,Active,Prod,Dara Kim,Phnom Penh DC1,10.10.8.12
pnh-vm-uat-201,Virtual Machine,Planned,UAT,Sreymom Ly,Phnom Penh DC2,10.10.8.300
,Database,Active,Prod,Lina Torres,Phnom Penh DC1,10.10.8.14
pnh-sw-40,Network Switch,Active,Prod,Piseth Noun,Phnom Penh DC1,10.10.8.15
pnh-db-postg-40,Database,Active,Prod,Lina Torres,Phnom Penh DC2,10.10.8.16
`;
/** Use people who exist, so the only errors in the sample are the deliberate ones. */
function sampleFor(users: Database["users"]): string {
  const known = new Set(users.map((u) => u.name));
  const active = users.filter((u) => u.active);
  return ["Sokha Chan", "Dara Kim", "Sreymom Ly", "Lina Torres", "Piseth Noun"].reduce(
    (text, name, i) =>
      known.has(name) ? text : text.replaceAll(name, active[i % active.length].name),
    SAMPLE,
  );
}
const HINTS: Record<Field, RegExp> = {
  name: /name|host/i,
  type: /type|class/i,
  status: /status|state/i,
  environment: /env/i,
  owner: /owner|respons/i,
  location: /loc|site/i,
  ipAddress: /ip/i,
};
const MAX_ROWS = 2000;

interface Checked {
  row: number;
  values: Record<Field, string>;
  errors: Partial<Record<Field, string>>;
  input: CiInput;
}

function Importer({ data }: { data: Data }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const tenantId = useSession((s) => s.tenantId);
  const { canType } = usePermissions();
  const [step, setStep] = useState(0);
  const [fileName, setFileName] = useState("");
  const [rows, setRows] = useState<RawRow[]>([]);
  const [map, setMap] = useState<Record<Field, string>>({} as Record<Field, string>);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<CI[]>([]);
  const [over, setOver] = useState(false);
  const headers = Object.keys(rows[0] ?? {});

  const accept = (list: RawRow[], name: string) => {
    if (!list.length) {
      toast.error("That file has no data rows.");
      return;
    }
    if (list.length > MAX_ROWS) toast.warning(`Only the first ${MAX_ROWS} rows will be used.`);
    const cols = Object.keys(list[0]);
    setMap(
      Object.fromEntries(
        FIELDS.map((f) => [f, cols.find((c) => HINTS[f].test(c)) ?? ""]),
      ) as Record<Field, string>,
    );
    setRows(list.slice(0, MAX_ROWS));
    setFileName(name);
    setStep(1);
  };
  const read = async (file: File) => {
    try {
      if (/\.(xlsx|xls)$/i.test(file.name)) {
        const XLSX = await import("xlsx");
        const book = XLSX.read(await file.arrayBuffer());
        accept(
          XLSX.utils
            .sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]], {
              defval: "",
              raw: false,
            })
            .map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, String(v)]))),
          file.name,
        );
      } else if (/\.csv$/i.test(file.name))
        accept(
          Papa.parse<RawRow>(await file.text(), { header: true, skipEmptyLines: "greedy" }).data,
          file.name,
        );
      else toast.error("Use a .csv, .xlsx or .xls file.");
    } catch {
      toast.error("Could not read that file", {
        description: "Check that it opens in a spreadsheet app, then try again.",
      });
    }
  };

  const checked = useMemo<Checked[]>(() => {
    const existing = new Set(data.cis.map((c) => c.name.toLowerCase()));
    return rows.map((raw, i) => {
      const values = Object.fromEntries(
        FIELDS.map((f) => [f, map[f] ? (raw[map[f]] ?? "").trim() : ""]),
      ) as Record<Field, string>;
      const errors: Checked["errors"] = {};
      const type = data.ciTypes.find((t) =>
        [t.name.toLowerCase(), t.id].includes(values.type.toLowerCase()),
      );
      const owner = data.users.find((u) =>
        [u.name.toLowerCase(), u.email.toLowerCase()].includes(values.owner.toLowerCase()),
      );
      const status = CI_STATUSES.find((s) => s.toLowerCase() === values.status.toLowerCase());
      const environment = ENVIRONMENTS.find(
        (s) => s.toLowerCase() === values.environment.toLowerCase(),
      );
      if (!values.name) errors.name = "Name is required";
      else if (existing.has(values.name.toLowerCase())) errors.name = "Name already exists";
      existing.add(values.name.toLowerCase());
      if (!type) errors.type = values.type ? "Unknown CI type" : "Type is required";
      else if (!canType("create", type.id)) errors.type = "Your role cannot create this type";
      if (values.status && !status) errors.status = "Unknown status";
      if (values.environment && !environment) errors.environment = "Use Prod, UAT or Dev";
      if (values.owner && !owner) errors.owner = "No such user";
      if (values.ipAddress && !IPV4.test(values.ipAddress))
        errors.ipAddress = "Not a valid IPv4 address";
      return {
        row: i + 2,
        values,
        errors,
        input: {
          name: values.name,
          typeId: type?.id ?? "",
          status: status ?? "Active",
          environment: environment ?? "Prod",
          ownerId: owner?.id ?? null,
          location: values.location,
          ipAddress: values.ipAddress,
          tenantId: tenantId === "all" ? "T-1" : tenantId,
          lifecycleStage: "Deployed",
          purchaseDate: null,
          warrantyExpiry: null,
          source: "Import",
          attributes: {},
          tags: ["imported"],
        },
      };
    });
  }, [rows, map, data, tenantId, canType]);
  const valid = checked.filter((c) => !Object.keys(c.errors).length);

  const run = async () => {
    setStep(3);
    setProgress(0);
    for (let p = 10; p <= 90; p += 10) {
      await sleep(130);
      setProgress(p);
    }
    const ok = await runAction(
      async () => setResult(await createCis(valid.map((v) => v.input))),
      `Imported ${valid.length} CIs`,
      fileName,
    );
    if (ok) {
      setProgress(100);
      setStep(4);
    } else setStep(2);
  };
  const reset = () => {
    setStep(0);
    setRows([]);
    setResult([]);
    setFileName("");
  };

  return (
    <Card>
      <CardHeader>
        <Stepper
          steps={["Upload", "Map columns", "Preview", "Import"]}
          current={Math.min(step, 4)}
        />
      </CardHeader>
      <CardContent>
        {step === 0 && (
          <div className="flex flex-col gap-3">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setOver(true);
              }}
              onDragLeave={() => setOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setOver(false);
                const f = e.dataTransfer.files[0];
                if (f) void read(f);
              }}
              className={cn(
                "flex flex-col items-center gap-2 rounded-2xl border border-dashed px-6 py-14 text-center hover:bg-muted/40 focus-visible:outline-2",
                over && "border-primary bg-primary/10",
              )}
            >
              <Upload className="size-6 text-muted-foreground" />
              <span className="font-medium">Drop a CSV or Excel file, or click to choose</span>
              <span className="text-sm text-muted-foreground">
                The file is read in your browser and never uploaded.
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.xlsx,.xls"
              className="sr-only"
              tabIndex={-1}
              aria-label="Choose a file"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void read(f);
                e.target.value = "";
              }}
            />
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                onClick={() =>
                  accept(
                    Papa.parse<RawRow>(sampleFor(data.users), {
                      header: true,
                      skipEmptyLines: true,
                    }).data,
                    "sample.csv",
                  )
                }
              >
                <FileSpreadsheet />
                Try sample data
              </Button>
              <Button
                variant="ghost"
                onClick={() => downloadFile("cmdb-import-sample.csv", sampleFor(data.users))}
              >
                <Download />
                Download the sample
              </Button>
            </div>
          </div>
        )}
        {step === 1 && (
          <>
            <p className="mb-4 text-muted-foreground">
              {fileName}: {rows.length} rows, {headers.length} columns. Match each CMDB field to a
              column.
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {FIELDS.map((f) => (
                <FormRow
                  key={f}
                  label={humanize(f)}
                  required={REQUIRED.includes(f)}
                  error={REQUIRED.includes(f) && !map[f] ? "Pick a column" : undefined}
                  hint={map[f] ? `First value: ${rows[0]?.[map[f]] || "(empty)"}` : "Not imported"}
                >
                  {(id) => (
                    <SimpleSelect
                      id={id}
                      value={map[f] || "__none"}
                      onChange={(v) => setMap({ ...map, [f]: v === "__none" ? "" : v })}
                      options={[
                        { value: "__none", label: "Do not import" },
                        ...headers.map((h) => ({ value: h, label: h })),
                      ]}
                    />
                  )}
                </FormRow>
              ))}
            </div>
            <div className="mt-6 flex justify-between">
              <Button variant="outline" onClick={reset}>
                Start over
              </Button>
              <Button disabled={REQUIRED.some((f) => !map[f])} onClick={() => setStep(2)}>
                Check the data
              </Button>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <p className="mb-3">
              <span className="text-ok">{valid.length} ready</span>,{" "}
              <span className={cn(checked.length > valid.length && "text-crit")}>
                {checked.length - valid.length} with errors
              </span>
              . Rows with errors are skipped.
            </p>
            <div className="max-h-96 overflow-auto rounded-xl border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Row</TableHead>
                    {FIELDS.map((f) => (
                      <TableHead key={f}>{humanize(f)}</TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {checked.slice(0, 100).map((c) => (
                    <TableRow key={c.row}>
                      <TableCell className="text-muted-foreground tabular-nums">{c.row}</TableCell>
                      {FIELDS.map((f) => (
                        <TableCell key={f} className={cn("align-top", c.errors[f] && "bg-crit/10")}>
                          {c.values[f] || "–"}
                          {c.errors[f] && (
                            <span className="block text-xs text-crit">{c.errors[f]}</span>
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            {checked.length > 100 && (
              <p className="mt-2 text-xs text-muted-foreground">
                Showing the first 100 of {checked.length} rows.
              </p>
            )}
            <div className="mt-6 flex justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>
                Back to mapping
              </Button>
              <Button disabled={!valid.length} onClick={() => void run()}>
                Import {valid.length} CIs
              </Button>
            </div>
          </>
        )}
        {step === 3 && (
          <div className="mx-auto flex max-w-md flex-col gap-3 py-14 text-center" role="status">
            <p className="font-medium">Importing {valid.length} CIs…</p>
            <Progress value={progress} aria-label="Import progress" />
            <p className="text-sm text-muted-foreground">{progress}%</p>
          </div>
        )}
        {step === 4 && (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <CircleCheck className="size-8 text-ok" />
            <p className="font-medium">{result.length} CIs imported</p>
            <p className="text-sm text-muted-foreground">
              Their type attributes are still empty, so they appear in Data Quality.
            </p>
            <div className="mt-3 flex gap-2">
              <Button variant="outline" onClick={reset}>
                Import another file
              </Button>
              <Button nativeButton={false} render={<Link href="/cis?source=Import" />}>
                View imported CIs
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Exporter({ data }: { data: Data }) {
  const { url, rows, visible } = useCiFilter(data);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Export inventory</CardTitle>
        <CardDescription>Filter first, or export everything you can see.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap gap-2">
          <FacetFilter
            label="Type"
            selected={url.list("type")}
            onChange={(v) => url.set({ type: v.join(",") })}
            options={data.ciTypes.map((t) => ({ value: t.id, label: t.name }))}
          />
          <FacetFilter
            label="Status"
            selected={url.list("status")}
            onChange={(v) => url.set({ status: v.join(",") })}
            options={CI_STATUSES.map((s) => ({ value: s, label: s }))}
          />
          <FacetFilter
            label="Environment"
            selected={url.list("env")}
            onChange={(v) => url.set({ env: v.join(",") })}
            options={ENVIRONMENTS.map((s) => ({ value: s, label: s }))}
          />
        </div>
        <p>
          <span className="text-2xl font-semibold">{rows.length}</span>{" "}
          <span className="text-muted-foreground">of {visible.length} CIs will be exported</span>
        </p>
        <Button
          className="w-fit"
          disabled={!rows.length}
          onClick={() =>
            void runAction(async () => {
              await sleep(400);
              exportCis(rows, data);
            }, `Exported ${rows.length} CIs to CSV`)
          }
        >
          <Download />
          Download CSV
        </Button>
      </CardContent>
    </Card>
  );
}
export function ImportExportView() {
  const url = useUrlState();
  const { canAny } = usePermissions();
  return (
    <Resource keys={KEYS}>
      {(data) => (
        <Tabs
          value={url.get("tab", "import")}
          onValueChange={(v) => url.set({ tab: String(v) })}
          className="gap-4"
        >
          <TabsList>
            <TabsTrigger value="import" className="px-4">
              Import
            </TabsTrigger>
            <TabsTrigger value="export" className="px-4">
              Export
            </TabsTrigger>
          </TabsList>
          <TabsContent value="import">
            {canAny("create") ? (
              <Importer data={data} />
            ) : (
              <EmptyState
                title="Your role cannot import CIs"
                text="Ask a CMDB Manager, or switch role from the user menu."
              />
            )}
          </TabsContent>
          <TabsContent value="export">
            <Exporter data={data} />
          </TabsContent>
        </Tabs>
      )}
    </Resource>
  );
}
