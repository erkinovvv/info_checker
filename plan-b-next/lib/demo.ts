import { currentReports, decide } from "./trust.mjs";

export type Report = {
  sourceId: string;
  at: number;
  status: "open" | "closed";
  verified: boolean;
};

export const places = {
  A: {
    name: "Чарвак A",
    photo: "garden",
    reports: [
      { sourceId: "a1", at: 562, status: "closed", verified: true },
      { sourceId: "a2", at: 590, status: "closed", verified: true },
    ],
  },
  B: {
    name: "Чимган B",
    photo: "pool",
    reports: [
      { sourceId: "b1", at: 575, status: "open", verified: true },
      { sourceId: "b2", at: 595, status: "open", verified: true },
    ],
  },
} satisfies Record<string, { name: string; photo: string; reports: Report[] }>;

export const visit: Report = { sourceId: "b3", at: 660, status: "open", verified: true };

export const clock = (n: number) =>
  `${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")}`;

const labels = {
  open: "Бассейн открыт",
  closed: "Бассейн закрыт",
  conflict: "Сообщения расходятся",
  unknown: "Мало свежих данных",
};

export function placeData(id: keyof typeof places, now: number, confirmed: boolean) {
  const place = places[id];
  const reports = confirmed && id === "B" ? [...place.reports, visit] : place.reports;
  const status = decide(reports, now) as keyof typeof labels;
  return {
    id, name: place.name, photo: place.photo, status, label: labels[status],
    sources: currentReports(reports, now) as Pick<Report, "sourceId" | "at" | "status">[],
  };
}
