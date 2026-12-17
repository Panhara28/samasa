"use client";
import { Settings, UserCog } from "lucide-react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePermissions } from "@/hooks/use-permissions";
import { useT } from "@/lib/i18n";
import { useDb } from "@/stores/db";
import { useSession } from "@/stores/session";

export const initials = (name: string) =>
  name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("");

/** User menu with the role switcher that demonstrates RBAC. */
export function UserMenu({
  trigger,
  side = "bottom",
}: {
  trigger: React.ReactElement;
  side?: "bottom" | "right";
}) {
  const router = useRouter();
  const t = useT();
  const { user, role } = usePermissions();
  const roles = useDb((s) => s.db.roles);
  const users = useDb((s) => s.db.users);
  const tenants = useDb((s) => s.db.tenants);
  const tenantId = useSession((s) => s.tenantId);
  const set = useSession((s) => s.set);
  const switchRole = (roleId: string) => {
    const next = users.find((u) => u.roleId === roleId && u.active);
    const name = roles.find((r) => r.id === roleId)?.name;
    if (!next) {
      toast.error(`No active user has the ${name} role.`);
      return;
    }
    set({ userId: next.id });
    toast.success(`Now signed in as ${next.name}`, { description: `Role: ${name}` });
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={trigger} />
      <DropdownMenuContent side={side} align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="block text-sm font-medium text-foreground">{user.name}</span>
            <span className="block truncate text-xs font-normal">{user.email}</span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex items-center gap-1.5">
            <UserCog className="size-3.5" />
            {t("Switch role")}
          </DropdownMenuLabel>
          <DropdownMenuRadioGroup value={role.id} onValueChange={(v) => switchRole(String(v))}>
            {roles.map((r) => (
              <DropdownMenuRadioItem closeOnClick key={r.id} value={r.id}>
                {r.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        {/* The header switcher is hidden on phones, so the choice is offered here. */}
        <DropdownMenuGroup className="sm:hidden">
          <DropdownMenuLabel>{t("Tenant")}</DropdownMenuLabel>
          <DropdownMenuRadioGroup
            value={tenantId}
            onValueChange={(v) => set({ tenantId: String(v) })}
          >
            <DropdownMenuRadioItem closeOnClick value="all">
              {t("All tenants")}
            </DropdownMenuRadioItem>
            {tenants
              .filter((x) => x.active)
              .map((x) => (
                <DropdownMenuRadioItem closeOnClick key={x.id} value={x.id}>
                  {x.name}
                </DropdownMenuRadioItem>
              ))}
          </DropdownMenuRadioGroup>
          <DropdownMenuSeparator />
        </DropdownMenuGroup>
        <DropdownMenuItem onClick={() => router.push("/settings")}>
          <Settings />
          {t("Settings")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
