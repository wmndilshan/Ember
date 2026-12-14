import { CredentialType } from "@/generated/prisma";
import { createExecutor, fail, requireFields } from "../../_shared/executor";
import { httpRequest } from "../../_shared/http";
import { rowsToRecord } from "../../_shared/params";
import { getGoogleAccessToken } from "../_google/auth";

const parseRows = (
  text: string | undefined,
  render: (t: string | undefined) => string,
) =>
  String(text ?? "")
    .split("\n")
    .filter((line) => line.trim())
    .map((line) => line.split("|").map((cell) => render(cell.trim())));

export const executor = createExecutor<{
  credentialId?: string;
  operation?: "append" | "read" | "update" | "clear";
  spreadsheetId?: string;
  range?: string;
  appendMode?: "columns" | "rows";
  columns?: unknown;
  values?: string;
  updateValues?: string;
}>({
  name: "google-sheets",
  defaultVariable: "sheet",
  run: async ({ data, render, jsonSecret }) => {
    requireFields("Google Sheets", data, {
      credentialId: "Service account",
      spreadsheetId: "Spreadsheet ID",
      range: "Range",
    });
    const token = await getGoogleAccessToken(
      await jsonSecret(
        data.credentialId,
        CredentialType.GOOGLE_SERVICE_ACCOUNT,
      ),
      ["https://www.googleapis.com/auth/spreadsheets"],
    );
    const headers = { Authorization: `Bearer ${token}` };
    const sheetId = encodeURIComponent(render(data.spreadsheetId));
    const range = render(data.range);
    const valuesUrl = (r: string) =>
      `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(r)}`;

    switch (data.operation ?? "append") {
      case "read": {
        const { data: res } = await httpRequest(valuesUrl(range), { headers });
        const rows = ((res as { values?: string[][] }).values ??
          []) as string[][];
        const [header, ...rest] = rows;
        const records = header
          ? rest.map((row) =>
              Object.fromEntries(header.map((h, i) => [h, row[i] ?? ""])),
            )
          : [];
        return { output: { rows, records, count: rows.length } };
      }
      case "clear": {
        await httpRequest(`${valuesUrl(range)}:clear`, {
          method: "POST",
          headers,
          json: {},
        });
        return { output: { clearedRange: range } };
      }
      case "update": {
        requireFields("Google Sheets", data, { updateValues: "Values" });
        const { data: res } = await httpRequest(valuesUrl(range), {
          method: "PUT",
          headers,
          query: { valueInputOption: "USER_ENTERED" },
          json: { values: parseRows(data.updateValues, render) },
        });
        const r = res as {
          updatedRange?: string;
          updatedRows?: number;
          updatedCells?: number;
        };
        return {
          output: {
            updatedRange: r.updatedRange,
            updatedRows: r.updatedRows,
            updatedCells: r.updatedCells,
          },
        };
      }
      default: {
        let values: string[][];
        if (data.appendMode === "rows") {
          requireFields("Google Sheets", data, { values: "Rows" });
          values = parseRows(data.values, render);
        } else {
          const record = rowsToRecord(data.columns, render);
          if (!Object.keys(record).length)
            fail("Google Sheets: add at least one column");
          // Map by header: read row 1 of the sheet, then place each value under its header.
          const sheetName = range.split("!")[0];
          const { data: head } = await httpRequest(
            valuesUrl(`${sheetName}!1:1`),
            { headers },
          );
          const header = ((head as { values?: string[][] }).values?.[0] ??
            []) as string[];
          if (!header.length)
            fail("Google Sheets: row 1 has no headers to map columns to");
          const unknown = Object.keys(record).filter(
            (k) => !header.includes(k),
          );
          if (unknown.length)
            fail(
              `Google Sheets: no column header named ${unknown.map((k) => `"${k}"`).join(", ")}`,
            );
          values = [header.map((h) => record[h] ?? "")];
        }
        const { data: res } = await httpRequest(`${valuesUrl(range)}:append`, {
          method: "POST",
          headers,
          query: {
            valueInputOption: "USER_ENTERED",
            insertDataOption: "INSERT_ROWS",
          },
          json: { values },
        });
        const updates = (
          res as { updates?: { updatedRange?: string; updatedRows?: number } }
        ).updates;
        return {
          output: {
            updatedRange: updates?.updatedRange,
            updatedRows: updates?.updatedRows,
          },
        };
      }
    }
  },
});
