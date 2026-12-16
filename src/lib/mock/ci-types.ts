import type { AttributeDef, CIType } from "@/types";

const a = (key: string, label: string, type: AttributeDef["type"], required = false, options?: string[]): AttributeDef => ({
  key, label, type, required, ...(options ? { options } : {}),
});

export const ciTypesSeed: CIType[] = [
  { id: "server", name: "Physical Server", icon: "server", category: "Hardware", description: "Rack and blade servers", attributes: [
    a("serialNumber", "Serial number", "text", true), a("model", "Model", "select", true, ["Dell PowerEdge R760", "HPE DL380 Gen11", "Lenovo SR650 V3"]),
    a("cpuCores", "CPU cores", "number", true), a("ramGb", "RAM (GB)", "number", true), a("rackUnit", "Rack unit", "text"), a("os", "Operating system", "select", false, ["Ubuntu 24.04", "RHEL 9.4", "Windows Server 2022"]) ] },
  { id: "vm", name: "Virtual Machine", icon: "monitor-cog", category: "Hardware", description: "VMware and Hyper-V guests", attributes: [
    a("vcpu", "vCPU", "number", true), a("ramGb", "RAM (GB)", "number", true), a("diskGb", "Disk (GB)", "number"), a("os", "Operating system", "select", true, ["Ubuntu 24.04", "RHEL 9.4", "Windows Server 2022"]), a("hypervisor", "Hypervisor", "select", false, ["VMware ESXi 8", "Hyper-V 2022"]), a("backup", "Backed up", "boolean") ] },
  { id: "workstation", name: "Workstation", icon: "laptop", category: "Hardware", description: "Laptops and desktops", attributes: [
    a("serialNumber", "Serial number", "text", true), a("model", "Model", "text", true), a("assignedTo", "Assigned to", "text"), a("encrypted", "Disk encrypted", "boolean"), a("os", "Operating system", "select", false, ["Windows 11 23H2", "macOS 15", "Ubuntu 24.04"]) ] },
  { id: "storage", name: "Storage Array", icon: "hard-drive", category: "Hardware", description: "SAN and NAS arrays", attributes: [
    a("serialNumber", "Serial number", "text", true), a("capacityTb", "Capacity (TB)", "number", true), a("usedTb", "Used (TB)", "number"), a("raid", "RAID level", "select", false, ["RAID 5", "RAID 6", "RAID 10"]) ] },
  { id: "network", name: "Switch / Router", icon: "network", category: "Network", description: "L2/L3 network devices", attributes: [
    a("serialNumber", "Serial number", "text", true), a("vendor", "Vendor", "select", true, ["Cisco", "Juniper", "Aruba"]), a("firmware", "Firmware", "text", true), a("ports", "Ports", "number"), a("mgmtIp", "Management IP", "ip", true) ] },
  { id: "firewall", name: "Firewall", icon: "brick-wall-shield", category: "Network", description: "Perimeter and internal firewalls", attributes: [
    a("vendor", "Vendor", "select", true, ["Fortinet", "Palo Alto", "Check Point"]), a("firmware", "Firmware", "text", true), a("mgmtIp", "Management IP", "ip", true), a("haPair", "HA pair", "boolean") ] },
  { id: "database", name: "Database", icon: "database", category: "Software", description: "Database instances", attributes: [
    a("engine", "Engine", "select", true, ["PostgreSQL", "MySQL", "Oracle", "SQL Server"]), a("version", "Version", "text", true), a("port", "Port", "number", true), a("sizeGb", "Size (GB)", "number"), a("replicated", "Replicated", "boolean") ] },
  { id: "application", name: "Application", icon: "app-window", category: "Software", description: "Business and web applications", attributes: [
    a("version", "Version", "text", true), a("runtime", "Runtime", "select", true, ["Node.js 22", "Java 21", ".NET 8", "PHP 8.3"]), a("url", "URL", "text"), a("repository", "Repository", "text"), a("internetFacing", "Internet facing", "boolean") ] },
  { id: "middleware", name: "Middleware", icon: "layers", category: "Software", description: "Web servers, brokers and caches", attributes: [
    a("product", "Product", "select", true, ["nginx", "Apache Tomcat", "RabbitMQ", "Redis", "Keycloak"]), a("version", "Version", "text", true), a("port", "Port", "number") ] },
  { id: "service", name: "Business Service", icon: "briefcase", category: "Service", description: "Customer-facing business services", attributes: [
    a("sla", "SLA (%)", "number", true), a("rto", "RTO (hours)", "number"), a("rpo", "RPO (hours)", "number"), a("goLive", "Go-live date", "date") ] },
  { id: "cloud", name: "Cloud Resource", icon: "cloud", category: "Cloud", description: "AWS and Azure resources", attributes: [
    a("provider", "Provider", "select", true, ["AWS", "Azure"]), a("resourceType", "Resource type", "select", true, ["EC2", "S3", "RDS", "Azure VM", "Blob Storage"]), a("region", "Region", "text", true), a("monthlyCost", "Monthly cost (USD)", "number") ] },
  { id: "license-ci", name: "Software License", icon: "key-round", category: "License", description: "Licence entitlements tracked as CIs", attributes: [
    a("vendor", "Vendor", "text", true), a("seats", "Seats", "number", true), a("renewal", "Renewal date", "date") ] },
];
