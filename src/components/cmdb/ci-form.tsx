"use client";
import { canUseTenant } from "@/lib/tenancy";
import { useTenant } from "@/hooks/use-tenant";
import { zodResolver } from "@hookform/resolvers/zod";
import { CalendarIcon, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Controller, useForm, useWatch, type Resolver } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Switch } from "@/components/ui/switch";
import { usePermissions } from "@/hooks/use-permissions";
import { runAction } from "@/lib/actions";
import { createCi, updateCi, type CiInput } from "@/lib/api";
import { dateFieldValue } from "@/lib/domain";
import { useT } from "@/lib/i18n";
import { cn } from "@/lib/utils";
import { useDb } from "@/stores/db";
import { useUi } from "@/stores/ui";
import {
  CI_STATUSES,
  ENVIRONMENTS,
  LIFECYCLE_STAGES,
  type AttributeDef,
  type AttributeValue,
  type CI,
  type CIType,
} from "@/types";
import { IPV4 } from "@/lib/validation";
import { FormRow, SimpleSelect, toOptions } from "./controls";

/** Build the validator for one attribute from its no-code definition. */
function attributeSchema(a: AttributeDef) {
  return z.custom<AttributeValue>().superRefine((v, ctx) => {
    const empty = v === null || v === undefined || v === "";
    if (empty) {
      if (a.required && a.type !== "boolean")
        ctx.addIssue({ code: "custom", message: `${a.label} is required` });
      return;
    }
    if (a.type === "number" && !Number.isFinite(Number(v)))
      ctx.addIssue({ code: "custom", message: "Enter a number" });
    if (a.type === "ip" && !IPV4.test(String(v)))
      ctx.addIssue({ code: "custom", message: "Enter a valid IPv4 address" });
    if (a.type === "select" && a.options && !a.options.includes(String(v)))
      ctx.addIssue({ code: "custom", message: "Pick one of the options" });
  });
}
const schemaFor = (type: CIType | undefined) =>
  z.object({
    name: z.string().trim().min(2, "Enter at least 2 characters").max(80),
    typeId: z.string().min(1),
    status: z.enum(CI_STATUSES),
    environment: z.enum(ENVIRONMENTS),
    ownerId: z.string(),
    location: z.string(),
    ipAddress: z.string().refine((v) => !v || IPV4.test(v), "Enter a valid IPv4 address"),
    tenantId: z.string().min(1, "Pick a tenant"),
    lifecycleStage: z.enum(LIFECYCLE_STAGES),
    purchaseDate: z.string(),
    warrantyExpiry: z.string(),
    tags: z.string(),
    attributes: z.object(
      Object.fromEntries((type?.attributes ?? []).map((a) => [a.key, attributeSchema(a)])),
    ),
  });
interface FormValues {
  name: string;
  typeId: string;
  status: CI["status"];
  environment: CI["environment"];
  ownerId: string;
  location: string;
  ipAddress: string;
  tenantId: string;
  lifecycleStage: CI["lifecycleStage"];
  purchaseDate: string;
  warrantyExpiry: string;
  tags: string;
  attributes: Record<string, AttributeValue>;
}

export function DateField({
  id,
  value,
  onChange,
}: {
  id?: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const date = value ? new Date(value) : undefined;
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            id={id}
            type="button"
            variant="outline"
            className={cn("w-full justify-start font-normal", !date && "text-muted-foreground")}
          />
        }
      >
        <CalendarIcon />
        {date ? format(date, "d MMM yyyy") : "Pick a date"}
      </PopoverTrigger>
      <PopoverContent align="start" className="w-auto p-0">
        <Calendar
          mode="single"
          captionLayout="dropdown"
          startMonth={new Date(2010, 0)}
          endMonth={new Date(2040, 11)}
          defaultMonth={date}
          selected={date}
          onSelect={(d: Date | undefined) => {
            onChange(d ? format(d, "yyyy-MM-dd") : "");
            setOpen(false);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}

export function AttributeInput({
  def,
  value,
  onChange,
  id,
  invalid,
}: {
  def: AttributeDef;
  value: AttributeValue | undefined;
  onChange: (v: AttributeValue) => void;
  id?: string;
  invalid?: boolean;
}) {
  if (def.type === "boolean")
    return <Switch id={id} checked={value === true} onCheckedChange={(v) => onChange(v)} />;
  if (def.type === "select")
    return (
      <SimpleSelect
        id={id}
        invalid={invalid}
        value={String(value ?? "")}
        onChange={onChange}
        options={toOptions(def.options ?? [])}
      />
    );
  if (def.type === "date")
    return <DateField id={id} value={String(value ?? "")} onChange={onChange} />;
  return (
    <Input
      id={id}
      aria-invalid={invalid}
      inputMode={def.type === "number" ? "decimal" : undefined}
      value={String(value ?? "")}
      placeholder={def.type === "ip" ? "10.0.0.1" : undefined}
      onChange={(e) =>
        onChange(
          def.type === "number" &&
            e.target.value !== "" &&
            Number.isFinite(Number(e.target.value)) &&
            !e.target.value.endsWith(".")
            ? Number(e.target.value)
            : e.target.value,
        )
      }
    />
  );
}

function CiForm({ ci, onDone }: { ci?: CI; onDone: () => void }) {
  const t = useT();
  const router = useRouter();
  const types = useDb((s) => s.db.ciTypes);
  const users = useDb((s) => s.db.users);
  const allTenants = useDb((s) => s.db.tenants);
  const { forNew: forNewTenant, options: tenants } = useTenant();
  const { canType } = usePermissions();
  const allowed = types.filter((x) => (ci ? x.id === ci.typeId : canType("create", x.id)));
  const resolver = useMemo<Resolver<FormValues>>(
    () => (values, ctx, options) => {
      const type = types.find((x) => x.id === values.typeId);
      // A field nobody has touched is undefined, which Zod rejects before our own rule runs. Null means "left blank".
      const attributes = Object.fromEntries(
        (type?.attributes ?? []).map((a) => [a.key, values.attributes[a.key] ?? null]),
      );
      return zodResolver(schemaFor(type))(
        { ...values, attributes },
        ctx,
        options as never,
      ) as never;
    },
    [types],
  );
  const form = useForm<FormValues>({
    resolver,
    defaultValues: {
      name: ci?.name ?? "",
      typeId: ci?.typeId ?? allowed[0]?.id ?? "",
      status: ci?.status ?? "Active",
      environment: ci?.environment ?? "Prod",
      ownerId: ci?.ownerId ?? "",
      location: ci?.location ?? "",
      ipAddress: ci?.ipAddress ?? "",
      tenantId: ci?.tenantId ?? forNewTenant,
      lifecycleStage: ci?.lifecycleStage ?? "Deployed",
      purchaseDate: ci?.purchaseDate?.slice(0, 10) ?? "",
      warrantyExpiry: ci?.warrantyExpiry?.slice(0, 10) ?? "",
      tags: ci?.tags.join(", ") ?? "",
      attributes: { ...ci?.attributes },
    },
  });
  const {
    control,
    register,
    formState: { errors, isSubmitting },
  } = form;
  const typeId = useWatch({ control, name: "typeId" });
  const formTenant = useWatch({ control, name: "tenantId" });
  const { seesUser } = useTenant();
  // An owner who doesn't work in the tenant the CI moves to can't keep it.
  useEffect(() => {
    const owner = users.find((u) => u.id === form.getValues("ownerId"));
    if (owner && !canUseTenant(owner, formTenant)) form.setValue("ownerId", "");
  }, [formTenant, users, form]);
  const type = types.find((x) => x.id === typeId);

  const submit = form.handleSubmit(async (v) => {
    const attributes = Object.fromEntries(
      (type?.attributes ?? []).map((a) => {
        const x = v.attributes[a.key];
        return [
          a.key,
          x === undefined || x === null || x === ""
            ? a.type === "boolean"
              ? false
              : null
            : a.type === "number"
              ? Number(x)
              : x,
        ];
      }),
    );
    const input: CiInput = {
      ...v,
      name: v.name.trim(),
      ownerId: v.ownerId || null,
      purchaseDate: dateFieldValue(v.purchaseDate, ci?.purchaseDate),
      warrantyExpiry: dateFieldValue(v.warrantyExpiry, ci?.warrantyExpiry),
      tags: v.tags
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean),
      source: ci?.source ?? "Manual",
      attributes,
    };
    let createdId = "";
    const ok = await runAction(
      async () => {
        if (ci) await updateCi(ci.id, input);
        else createdId = (await createCi(input)).id;
      },
      ci ? "CI updated" : "CI created",
      input.name,
    );
    if (ok) {
      onDone();
      if (createdId) router.push(`/cis/${createdId}`);
    }
  });
  const select = (
    name: "status" | "environment" | "ownerId" | "tenantId" | "lifecycleStage",
    options: { value: string; label: string }[],
  ) =>
    function SelectField(id: string) {
      return (
        <Controller
          control={control}
          name={name}
          render={({ field }) => (
            <SimpleSelect id={id} value={field.value} onChange={field.onChange} options={options} />
          )}
        />
      );
    };

  return (
    <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-6 overflow-y-auto px-4 pb-4">
        <section className="grid gap-4 sm:grid-cols-2">
          <FormRow label="CI type" required className="sm:col-span-2">
            {(id) => (
              <Controller
                control={control}
                name="typeId"
                render={({ field }) => (
                  <SimpleSelect
                    id={id}
                    disabled={Boolean(ci)}
                    value={field.value}
                    onChange={(v) => {
                      field.onChange(v);
                      form.setValue("attributes", {});
                      form.clearErrors("attributes");
                    }}
                    options={allowed.map((x) => ({ value: x.id, label: x.name }))}
                  />
                )}
              />
            )}
          </FormRow>
          <FormRow label="Name" required error={errors.name?.message} className="sm:col-span-2">
            {(id) => (
              <Input
                id={id}
                autoFocus
                aria-invalid={Boolean(errors.name)}
                placeholder="pnh-srv-043"
                {...register("name")}
              />
            )}
          </FormRow>
          <FormRow label="Status">{select("status", toOptions(CI_STATUSES))}</FormRow>
          <FormRow label="Environment">{select("environment", toOptions(ENVIRONMENTS))}</FormRow>
          <FormRow label="Owner">
            {select(
              "ownerId",
              users
                .filter((u) => u.active && seesUser(u) && canUseTenant(u, formTenant))
                .map((u) => ({ value: u.id, label: u.name })),
            )}
          </FormRow>
          <FormRow label="Tenant">
            {select(
              "tenantId",
              // The tenants this user may use, plus the CI's own if it is not one of them.
              [
                ...tenants,
                ...allTenants.filter((x) => x.id === ci?.tenantId && !tenants.includes(x)),
              ].map((x) => ({ value: x.id, label: x.name })),
            )}
          </FormRow>
          <FormRow label="IP address" error={errors.ipAddress?.message}>
            {(id) => (
              <Input
                id={id}
                aria-invalid={Boolean(errors.ipAddress)}
                placeholder="10.0.0.1"
                {...register("ipAddress")}
              />
            )}
          </FormRow>
          <FormRow label="Location">
            {(id) => <Input id={id} placeholder="Phnom Penh DC1" {...register("location")} />}
          </FormRow>
          <FormRow label="Lifecycle stage">
            {select("lifecycleStage", toOptions(LIFECYCLE_STAGES))}
          </FormRow>
          <FormRow label="Tags" hint="Separate with commas">
            {(id) => <Input id={id} {...register("tags")} />}
          </FormRow>
          <FormRow label="Purchase date">
            {(id) => (
              <Controller
                control={control}
                name="purchaseDate"
                render={({ field }) => (
                  <DateField id={id} value={field.value} onChange={field.onChange} />
                )}
              />
            )}
          </FormRow>
          <FormRow label="Warranty expiry">
            {(id) => (
              <Controller
                control={control}
                name="warrantyExpiry"
                render={({ field }) => (
                  <DateField id={id} value={field.value} onChange={field.onChange} />
                )}
              />
            )}
          </FormRow>
        </section>
        {type && type.attributes.length > 0 && (
          <section className="border-t pt-4">
            <h3 className="mb-3 text-sm font-medium">{type.name} attributes</h3>
            <div className="grid gap-4 sm:grid-cols-2">
              {type.attributes.map((a) => (
                <Controller
                  key={`${type.id}-${a.key}`}
                  control={control}
                  name={`attributes.${a.key}`}
                  render={({ field, fieldState }) => (
                    <FormRow
                      label={a.label}
                      required={a.required}
                      error={fieldState.error?.message}
                    >
                      {(id) => (
                        <AttributeInput
                          def={a}
                          id={id}
                          value={field.value}
                          onChange={field.onChange}
                          invalid={Boolean(fieldState.error)}
                        />
                      )}
                    </FormRow>
                  )}
                />
              ))}
            </div>
          </section>
        )}
      </div>
      <SheetFooter className="flex-row justify-end border-t">
        <Button type="button" variant="outline" onClick={onDone}>
          {t("Cancel")}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting && <Loader2 className="animate-spin" />}
          {ci ? "Save changes" : "Create CI"}
        </Button>
      </SheetFooter>
    </form>
  );
}

/** App-wide create/edit sheet. Open it with `useUi.set({ ciForm: "new" | ciId })`. */
export function CiFormSheet() {
  const target = useUi((s) => s.ciForm);
  const set = useUi((s) => s.set);
  const ci = useDb((s) => s.db.cis.find((c) => c.id === target));
  const close = () => set({ ciForm: null });
  return (
    <Sheet
      open={target !== null}
      onOpenChange={(o) => {
        if (!o) close();
      }}
    >
      <SheetContent className="w-full! gap-0 sm:max-w-xl!">
        <SheetHeader>
          <SheetTitle>{ci ? `Edit ${ci.name}` : "Add configuration item"}</SheetTitle>
          <SheetDescription>
            {ci
              ? "Every change is written to the audit trail."
              : "Fields below adapt to the CI type you pick."}
          </SheetDescription>
        </SheetHeader>
        {target !== null && <CiForm key={target} ci={ci} onDone={close} />}
      </SheetContent>
    </Sheet>
  );
}
