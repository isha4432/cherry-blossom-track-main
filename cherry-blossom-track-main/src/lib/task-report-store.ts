import fs from "node:fs";
import path from "node:path";
import type { TaskReport } from "@/routes/_authenticated/reports";
import type { IndividualReport } from "@/routes/_authenticated/admin";
import type { IncompleteTaskShare } from "@/routes/_authenticated/inbox";

export interface DataStore {
  reports: TaskReport[];
  individualReports: IndividualReport[];
  sharedIncompleteTasks: IncompleteTaskShare[];
}

const DATA_DIR = path.join(process.cwd(), ".data");
const DATA_FILE = path.join(DATA_DIR, "store.json");

export function getStore(): DataStore {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    if (!fs.existsSync(DATA_FILE)) {
      const initial: DataStore = {
        reports: [],
        individualReports: [],
        sharedIncompleteTasks: [],
      };
      fs.writeFileSync(DATA_FILE, JSON.stringify(initial, null, 2), "utf-8");
      return initial;
    }
    const raw = fs.readFileSync(DATA_FILE, "utf-8");
    const parsed = JSON.parse(raw) as Partial<DataStore>;
    return {
      reports: parsed.reports || [],
      individualReports: parsed.individualReports || [],
      sharedIncompleteTasks: parsed.sharedIncompleteTasks || [],
    };
  } catch (err) {
    console.error("[TaskReportStore] Error reading data store:", err);
    return { reports: [], individualReports: [], sharedIncompleteTasks: [] };
  }
}

export function saveStore(store: DataStore): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2), "utf-8");
  } catch (err) {
    console.error("[TaskReportStore] Error writing data store:", err);
  }
}
