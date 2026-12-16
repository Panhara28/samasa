"use client";
import { useCallback } from "react";
import { useSession } from "@/stores/session";

/** English source string -> Khmer. Missing keys fall back to English. */
const KM: Record<string, string> = {
  Overview: "ទិដ្ឋភាពទូទៅ", Configuration: "ការកំណត់រចនាសម្ព័ន្ធ", Discovery: "ការស្វែងរក", "Service Management": "ការគ្រប់គ្រងសេវា", "Lifecycle & Reports": "វដ្តជីវិត និងរបាយការណ៍", Administration: "រដ្ឋបាល", Governance: "អភិបាលកិច្ច",
  Dashboard: "ផ្ទាំងគ្រប់គ្រង", "CI Explorer": "បញ្ជី CI", "Relationship Map": "ផែនទីទំនាក់ទំនង", "CI Types & Attributes": "ប្រភេទ CI និងលក្ខណៈ", "Audit Trail": "កំណត់ត្រាសវនកម្ម", "Import / Export": "នាំចូល / នាំចេញ", "Discovery Scans": "ការស្កេនស្វែងរក", Reconciliation: "ការផ្ទៀងផ្ទាត់", "Asset Labels (QR)": "ស្លាកទ្រព្យសម្បត្តិ (QR)",
  Incidents: "ឧប្បត្តិហេតុ", Changes: "ការផ្លាស់ប្ដូរ", Problems: "បញ្ហា", "Service Catalog": "កាតាឡុកសេវា", "Service Map": "ផែនទីសេវា", Lifecycle: "វដ្តជីវិត", "Licenses & Contracts": "អាជ្ញាបណ្ណ និងកិច្ចសន្យា", "Data Quality": "គុណភាពទិន្នន័យ", "Reports & Audit": "របាយការណ៍ និងសវនកម្ម", "Baselines & Drift": "មូលដ្ឋាន និងគម្លាត", Vulnerabilities: "ចំណុចខ្សោយ",
  Integrations: "ការតភ្ជាប់ប្រព័ន្ធ", "Users & Roles": "អ្នកប្រើប្រាស់ និងតួនាទី", Workflows: "លំហូរការងារ", "Backup & Restore": "បម្រុងទុក និងស្ដារ", Tenants: "អង្គភាព", "Security & Credentials": "សុវត្ថិភាព និងព័ត៌មានសម្ងាត់", "System Health (HA)": "សុខភាពប្រព័ន្ធ (HA)", Settings: "ការកំណត់", "Governance Center": "មជ្ឈមណ្ឌលអភិបាលកិច្ច",
  "Estate health, tickets and recent activity at a glance": "សុខភាពប្រព័ន្ធ សំបុត្រការងារ និងសកម្មភាពថ្មីៗ", "Search, filter and manage every configuration item": "ស្វែងរក ត្រង និងគ្រប់គ្រង CI ទាំងអស់", "Explore how configuration items depend on each other": "មើលទំនាក់ទំនងរវាង CI", "Define CI types and their fields without code": "កំណត់ប្រភេទ CI ដោយមិនចាំបាច់សរសេរកូដ", "Who changed what, and when": "អ្នកណាបានកែអ្វី និងនៅពេលណា",
  "Language, appearance and demo data": "ភាសា រូបរាង និងទិន្នន័យសាកល្បង", "Track service interruptions and the CIs involved": "តាមដានការរំខានសេវា និង CI ដែលពាក់ព័ន្ធ", "Plan changes, assess impact and approve": "រៀបចំការផ្លាស់ប្ដូរ វាយតម្លៃផលប៉ះពាល់ និងអនុម័ត",
  "First setup": "ការរៀបចំដំបូង", "What to fill in first, what comes next, and why": "អ្វីត្រូវបំពេញមុន អ្វីបន្ទាប់ និងមូលហេតុ",
  Guide: "មគ្គុទ្ទេសក៍", "Take a tour": "មើលការណែនាំ", "Step-by-step tutorials for every module": "ការណែនាំមួយជំហានម្ដងៗសម្រាប់គ្រប់ផ្នែក",
  Home: "ទំព័រដើម", Search: "ស្វែងរក", "Add CI": "បន្ថែម CI", Filter: "តម្រង", "View all": "មើលទាំងអស់", Notifications: "ការជូនដំណឹង", "Mark all read": "សម្គាល់ថាបានអានទាំងអស់", "Switch role": "ប្ដូរតួនាទី", Tenant: "អង្គភាព", "All tenants": "អង្គភាពទាំងអស់", "Simulation mode": "របៀបសាកល្បង",
  "Total CIs": "CI សរុប", Active: "សកម្ម", "In maintenance": "កំពុងថែទាំ", "In Maintenance": "កំពុងថែទាំ", Retired: "ឈប់ប្រើ", Planned: "គ្រោងទុក", "Open incidents": "ឧប្បត្តិហេតុបើក", "Pending changes": "ការផ្លាស់ប្ដូររង់ចាំ", "Expiring licenses": "អាជ្ញាបណ្ណជិតផុតកំណត់", "Data quality score": "ពិន្ទុគុណភាពទិន្នន័យ",
  "CIs by type": "CI តាមប្រភេទ", "CIs by status": "CI តាមស្ថានភាព", "Equipment age": "អាយុឧបករណ៍", "Incident trend": "និន្នាការឧប្បត្តិហេតុ", "Top CIs by incidents": "CI ដែលមានឧប្បត្តិហេតុច្រើន", "Recent activity": "សកម្មភាពថ្មីៗ", "Business services": "សេវាអាជីវកម្ម", "Quick actions": "សកម្មភាពរហ័ស",
  Language: "ភាសា", Appearance: "រូបរាង", "Demo data": "ទិន្នន័យសាកល្បង", "Reset demo data": "កំណត់ទិន្នន័យសាកល្បងឡើងវិញ", Cancel: "បោះបង់", Save: "រក្សាទុក", Delete: "លុប", Edit: "កែប្រែ", Export: "នាំចេញ", "Try again": "ព្យាយាមម្ដងទៀត", "New incident": "ឧប្បត្តិហេតុថ្មី", "New change": "ការផ្លាស់ប្ដូរថ្មី", "Run scan": "ដំណើរការស្កេន",
  Name: "ឈ្មោះ", Type: "ប្រភេទ", Status: "ស្ថានភាព", Environment: "បរិស្ថាន", Owner: "ម្ចាស់", Location: "ទីតាំង", Source: "ប្រភព", Dark: "ងងឹត", Light: "ភ្លឺ", System: "តាមប្រព័ន្ធ", Columns: "ជួរឈរ",
};

export function useT() {
  const locale = useSession((s) => s.locale);
  return useCallback((text: string) => (locale === "km" ? (KM[text] ?? text) : text), [locale]);
}
