import type { Category } from "@prisma/client";

export type SeedModel = {
  slug: string;
  category: Category;
  brand: string;
  name: string;
  guidePriceTnd: number;
  specs: Record<string, string | number | boolean>;
};

export const SEED_MODELS: SeedModel[] = [
  { slug: "rtx3060", category: "GPU", brand: "NVIDIA", name: "GeForce RTX 3060 12GB", guidePriceTnd: 820, specs: { chipset: "GA106", vram: "12 GB", memoryType: "GDDR6", tdpW: 170, outputs: "3× DP, 1× HDMI" } },
  { slug: "rtx3070", category: "GPU", brand: "NVIDIA", name: "GeForce RTX 3070 8GB", guidePriceTnd: 1150, specs: { chipset: "GA104", vram: "8 GB", memoryType: "GDDR6", tdpW: 220, outputs: "3× DP, 1× HDMI" } },
  { slug: "rx6600", category: "GPU", brand: "AMD", name: "Radeon RX 6600 8GB", guidePriceTnd: 620, specs: { chipset: "Navi 23", vram: "8 GB", memoryType: "GDDR6", tdpW: 132, outputs: "3× DP, 1× HDMI" } },
  { slug: "gtx1660s", category: "GPU", brand: "NVIDIA", name: "GeForce GTX 1660 Super 6GB", guidePriceTnd: 480, specs: { chipset: "TU116", vram: "6 GB", memoryType: "GDDR6", tdpW: 125, outputs: "DP, HDMI, DVI" } },
  { slug: "r5-5600", category: "CPU", brand: "AMD", name: "Ryzen 5 5600", guidePriceTnd: 380, specs: { socket: "AM4", cores: 6, threads: 12, baseGhz: 3.5, boostGhz: 4.4, tdpW: 65 } },
  { slug: "i5-12400f", category: "CPU", brand: "Intel", name: "Core i5-12400F", guidePriceTnd: 420, specs: { socket: "LGA1700", cores: 6, threads: 12, baseGhz: 2.5, boostGhz: 4.4, tdpW: 65 } },
  { slug: "r7-5800x3d", category: "CPU", brand: "AMD", name: "Ryzen 7 5800X3D", guidePriceTnd: 900, specs: { socket: "AM4", cores: 8, threads: 16, baseGhz: 3.4, boostGhz: 4.5, tdpW: 105 } },
  { slug: "fury-16-ddr4", category: "RAM", brand: "Kingston", name: "Fury Beast 16GB (2×8GB) DDR4-3200", guidePriceTnd: 190, specs: { type: "DDR4", capacityGb: 16, speedMhz: 3200, modules: "2×8 GB", latency: "CL16" } },
  { slug: "vengeance-32-ddr5", category: "RAM", brand: "Corsair", name: "Vengeance 32GB (2×16GB) DDR5-5600", guidePriceTnd: 420, specs: { type: "DDR5", capacityGb: 32, speedMhz: 5600, modules: "2×16 GB", latency: "CL36" } },
  { slug: "970evo-1tb", category: "SSD", brand: "Samsung", name: "970 EVO Plus 1TB", guidePriceTnd: 260, specs: { interface: "NVMe PCIe 3.0 x4", formFactor: "M.2 2280", capacityGb: 1000, readMbs: 3500, writeMbs: 3300 } },
  { slug: "mx500-500", category: "SSD", brand: "Crucial", name: "MX500 500GB", guidePriceTnd: 130, specs: { interface: "SATA III", formFactor: "2.5\"", capacityGb: 500, readMbs: 560, writeMbs: 510 } },
  { slug: "nv2-1tb", category: "SSD", brand: "Kingston", name: "NV2 1TB", guidePriceTnd: 210, specs: { interface: "NVMe PCIe 4.0 x4", formFactor: "M.2 2280", capacityGb: 1000, readMbs: 3500, writeMbs: 2100 } },
  { slug: "wdblue-1tb", category: "HDD", brand: "WD", name: "Blue 1TB 7200 rpm", guidePriceTnd: 70, specs: { interface: "SATA III", formFactor: "3.5\"", capacityGb: 1000, rpm: 7200, cacheMb: 64 } },
  { slug: "barracuda-2tb", category: "HDD", brand: "Seagate", name: "BarraCuda 2TB", guidePriceTnd: 120, specs: { interface: "SATA III", formFactor: "3.5\"", capacityGb: 2000, rpm: 7200, cacheMb: 256 } },
  { slug: "b550-tomahawk", category: "MOTHERBOARD", brand: "MSI", name: "MAG B550 Tomahawk", guidePriceTnd: 560, specs: { socket: "AM4", chipset: "B550", formFactor: "ATX", memorySlots: 4, memoryType: "DDR4" } },
  { slug: "prime-b660m", category: "MOTHERBOARD", brand: "ASUS", name: "Prime B660M-A D4", guidePriceTnd: 450, specs: { socket: "LGA1700", chipset: "B660", formFactor: "Micro-ATX", memorySlots: 4, memoryType: "DDR4" } },
  { slug: "rm750x", category: "PSU", brand: "Corsair", name: "RM750x 750W", guidePriceTnd: 380, specs: { wattage: 750, efficiency: "80+ Gold", modular: "Full", formFactor: "ATX" } },
  { slug: "mwe550", category: "PSU", brand: "Cooler Master", name: "MWE 550 Bronze V2", guidePriceTnd: 180, specs: { wattage: 550, efficiency: "80+ Bronze", modular: "Non", formFactor: "ATX" } },
];
