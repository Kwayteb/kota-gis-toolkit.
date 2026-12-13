import {
  App,
  Modal,
  Notice,
  Plugin,
  PluginSettingTab,
  Setting,
  TFile
} from "obsidian";

interface GisToolkitSettings {
  gridFolder: string;
  defaultKecamatan: string;
}

const DEFAULT_SETTINGS: GisToolkitSettings = {
  gridFolder: "02 Grid Database/Grid",
  defaultKecamatan: "Banjarbaru Utara"
};

type LandUse =
  | "residential"
  | "commercial"
  | "market"
  | "government"
  | "industrial"
  | "agricultural"
  | "education"
  | "health"
  | "green_space"
  | "mixed"
  | "vacant"
  | "other";

type SurveyStatus = "pending" | "provisional" | "verified";

export default class BanjarbaruGisToolkit extends Plugin {
  settings: GisToolkitSettings;

  async onload() {
    await this.loadSettings();

    this.addCommand({
      id: "create-grid-note",
      name: "Create GIS grid note",
      callback: () => new GridNoteModal(this.app, this.settings, async (data) => {
        await this.createGridNote(data);
      }).open()
    });

    this.addCommand({
      id: "append-grid-change-log",
      name: "Append change log to current grid note",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const eligible = !!file && file.extension === "md";
        if (checking) return eligible;
        if (file) new ChangeLogModal(this.app, async (entry) => {
          await this.appendChangeLog(file, entry);
        }).open();
        return true;
      }
    });

    this.addSettingTab(new GisToolkitSettingTab(this.app, this));
  }

  onunload() {}

  async loadSettings() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
  }

  async saveSettings() {
    await this.saveData(this.settings);
  }

  private async ensureFolder(path: string) {
    const parts = path.split("/").filter(Boolean);
    let current = "";
    for (const part of parts) {
      current = current ? `${current}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(current)) {
        await this.app.vault.createFolder(current);
      }
    }
  }

  async createGridNote(data: GridFormData) {
    const id = data.gridId.trim().toUpperCase().replace(/\s+/g, "-");
    if (!/^[A-Z0-9_-]+$/.test(id)) {
      new Notice("Grid ID hanya boleh berisi huruf, angka, tanda - dan _.");
      return;
    }

    await this.ensureFolder(this.settings.gridFolder);
    const path = `${this.settings.gridFolder}/${id}.md`;
    if (this.app.vault.getAbstractFileByPath(path)) {
      new Notice(`Grid ${id} sudah ada. ID tidak boleh duplikat.`);
      return;
    }

    const today = new Date().toISOString().slice(0, 10);
    const content = `---
grid_id: "${id}"
kecamatan: "${yamlEscape(data.kecamatan)}"
kelurahan: "${yamlEscape(data.kelurahan)}"
land_use: "${data.landUse}"
secondary_use: "${data.secondaryUse}"
density: "${data.density}"
area_m2: ${data.areaM2 || "null"}
survey_status: "${data.status}"
last_verified: ${data.status === "verified" ? today : "null"}
map_version: "${yamlEscape(data.mapVersion)}"
change_status: "new"
source: "${yamlEscape(data.source)}"
---

# ${id}

## Ringkasan
${data.description || "Belum ada deskripsi."}

## Penggunaan lahan
- Dominan: ${data.landUse}
- Sekunder: ${data.secondaryUse || "Belum ditentukan"}
- Kepadatan: ${data.density}

## Catatan survei
- Status: ${data.status}
- Sumber: ${data.source || "Belum dicatat"}

## Riwayat perubahan

### ${today} — Pembuatan catatan
- Grid dibuat dalam database Obsidian.
- Versi peta: ${data.mapVersion || "Belum ditentukan"}.
`;

    await this.app.vault.create(path, content);
    const created = this.app.vault.getAbstractFileByPath(path);
    if (created instanceof TFile) {
      await this.app.workspace.getLeaf(true).openFile(created);
    }
    new Notice(`Catatan grid ${id} berhasil dibuat.`);
  }

  async appendChangeLog(file: TFile, entry: ChangeLogEntry) {
    const current = await this.app.vault.read(file);
    if (!/^grid_id:/m.test(current)) {
      new Notice("Catatan aktif tidak dikenali sebagai catatan grid GIS.");
      return;
    }
    const date = new Date().toISOString().slice(0, 10);
    const section = `\n\n### ${date} — ${entry.title}\n- Perubahan: ${entry.change}\n- Kategori baru: ${entry.newLandUse || "Tidak berubah"}\n- Status pemeriksaan: ${entry.status}\n- Sumber: ${entry.source || "Tidak dicatat"}\n`;
    await this.app.vault.modify(file, current + section);
    new Notice("Riwayat perubahan berhasil ditambahkan.");
  }
}

interface GridFormData {
  gridId: string;
  kecamatan: string;
  kelurahan: string;
  landUse: LandUse;
  secondaryUse: string;
  density: string;
  areaM2: string;
  status: SurveyStatus;
  mapVersion: string;
  source: string;
  description: string;
}

interface ChangeLogEntry {
  title: string;
  change: string;
  newLandUse: string;
  status: SurveyStatus;
  source: string;
}

function yamlEscape(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\n/g, " ");
}

class GridNoteModal extends Modal {
  private data: GridFormData = {
    gridId: "",
    kecamatan: "",
    kelurahan: "",
    landUse: "residential",
    secondaryUse: "",
    density: "medium",
    areaM2: "",
    status: "pending",
    mapVersion: "",
    source: "",
    description: ""
  };

  constructor(
    app: App,
    private settings: GisToolkitSettings,
    private onSubmit: (data: GridFormData) => Promise<void>
  ) {
    super(app);
    this.data.kecamatan = settings.defaultKecamatan;
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "Create GIS grid note" });

    new Setting(contentEl).setName("Grid ID").setDesc("Contoh: BB-UT-001")
      .addText(t => t.setPlaceholder("BB-UT-001").onChange(v => this.data.gridId = v));

    new Setting(contentEl).setName("Kecamatan")
      .addText(t => t.setValue(this.data.kecamatan).onChange(v => this.data.kecamatan = v));

    new Setting(contentEl).setName("Kelurahan")
      .addText(t => t.setPlaceholder("Nama kelurahan").onChange(v => this.data.kelurahan = v));

    new Setting(contentEl).setName("Penggunaan lahan dominan")
      .addDropdown(d => d
        .addOption("residential", "Permukiman")
        .addOption("commercial", "Komersial")
        .addOption("market", "Pasar")
        .addOption("government", "Pemerintahan")
        .addOption("industrial", "Industri")
        .addOption("agricultural", "Pertanian")
        .addOption("education", "Pendidikan")
        .addOption("health", "Kesehatan")
        .addOption("green_space", "Ruang terbuka hijau")
        .addOption("mixed", "Campuran")
        .addOption("vacant", "Lahan kosong")
        .addOption("other", "Lainnya")
        .setValue(this.data.landUse)
        .onChange(v => this.data.landUse = v as LandUse));

    new Setting(contentEl).setName("Penggunaan sekunder")
      .addText(t => t.setPlaceholder("Opsional").onChange(v => this.data.secondaryUse = v));

    new Setting(contentEl).setName("Kepadatan")
      .addDropdown(d => d.addOption("low", "Rendah")
        .addOption("medium", "Sedang")
        .addOption("high", "Tinggi")
        .setValue(this.data.density)
        .onChange(v => this.data.density = v));

    new Setting(contentEl).setName("Luas grid (m²)")
      .addText(t => t.setPlaceholder("10000").onChange(v => this.data.areaM2 = v));

    new Setting(contentEl).setName("Status survei")
      .addDropdown(d => d.addOption("pending", "Belum diperiksa")
        .addOption("provisional", "Sementara")
        .addOption("verified", "Terverifikasi")
        .setValue(this.data.status)
        .onChange(v => this.data.status = v as SurveyStatus));

    new Setting(contentEl).setName("Versi peta")
      .addText(t => t.setPlaceholder("2026-12").onChange(v => this.data.mapVersion = v));

    new Setting(contentEl).setName("Sumber data")
      .addText(t => t.setPlaceholder("OSM / survei lapangan / BIG").onChange(v => this.data.source = v));

    new Setting(contentEl).setName("Deskripsi")
      .addTextArea(t => t.setPlaceholder("Gambaran singkat grid...").onChange(v => this.data.description = v));

    new Setting(contentEl).addButton(b => b
      .setButtonText("Create grid")
      .setCta()
      .onClick(async () => {
        if (!this.data.gridId.trim()) {
          new Notice("Grid ID wajib diisi.");
          return;
        }
        await this.onSubmit(this.data);
        this.close();
      }));
  }

  onClose() {
    this.contentEl.empty();
  }
}

class ChangeLogModal extends Modal {
  private data: ChangeLogEntry = {
    title: "Pembaruan kondisi",
    change: "",
    newLandUse: "",
    status: "pending",
    source: ""
  };

  constructor(app: App, private onSubmit: (entry: ChangeLogEntry) => Promise<void>) {
    super(app);
  }

  onOpen() {
    const { contentEl } = this;
    contentEl.empty();
    contentEl.createEl("h2", { text: "Append grid change log" });

    new Setting(contentEl).setName("Judul perubahan")
      .addText(t => t.setValue(this.data.title).onChange(v => this.data.title = v));

    new Setting(contentEl).setName("Deskripsi perubahan")
      .addTextArea(t => t.setPlaceholder("Contoh: muncul bangunan komersial baru").onChange(v => this.data.change = v));

    new Setting(contentEl).setName("Kategori baru")
      .addText(t => t.setPlaceholder("Kosongkan jika tidak berubah").onChange(v => this.data.newLandUse = v));

    new Setting(contentEl).setName("Status pemeriksaan")
      .addDropdown(d => d.addOption("pending", "Belum diperiksa")
        .addOption("provisional", "Sementara")
        .addOption("verified", "Terverifikasi")
        .setValue(this.data.status)
        .onChange(v => this.data.status = v as SurveyStatus));

    new Setting(contentEl).setName("Sumber")
      .addText(t => t.setPlaceholder("Sumber perubahan").onChange(v => this.data.source = v));

    new Setting(contentEl).addButton(b => b.setButtonText("Add log").setCta()
      .onClick(async () => {
        if (!this.data.change.trim()) {
          new Notice("Deskripsi perubahan wajib diisi.");
          return;
        }
        await this.onSubmit(this.data);
        this.close();
      }));
  }

  onClose() {
    this.contentEl.empty();
  }
}

class GisToolkitSettingTab extends PluginSettingTab {
  plugin: BanjarbaruGisToolkit;

  constructor(app: App, plugin: BanjarbaruGisToolkit) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display(): void {
    const { containerEl } = this;
    containerEl.empty();
    containerEl.createEl("h2", { text: "Banjarbaru GIS Toolkit" });

    new Setting(containerEl).setName("Grid notes folder")
      .setDesc("Folder tempat catatan grid dibuat.")
      .addText(t => t.setValue(this.plugin.settings.gridFolder)
        .onChange(async v => {
          this.plugin.settings.gridFolder = v.trim() || DEFAULT_SETTINGS.gridFolder;
          await this.plugin.saveSettings();
        }));

    new Setting(containerEl).setName("Default kecamatan")
      .addText(t => t.setValue(this.plugin.settings.defaultKecamatan)
        .onChange(async v => {
          this.plugin.settings.defaultKecamatan = v;
          await this.plugin.saveSettings();
        }));
  }
}
