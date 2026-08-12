use calamine::{open_workbook_auto, Reader};
use rust_xlsxwriter::Workbook;
use serde::Serialize;
use std::path::Path;

#[derive(Serialize)]
pub struct SheetResult {
    pub path: String,
    pub rows: u32,
    pub cols: u32,
}

fn extension(path: &str) -> String {
    Path::new(path)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("")
        .to_lowercase()
}

fn read_csv(path: &str) -> Result<Vec<Vec<String>>, String> {
    let mut rdr = csv::ReaderBuilder::new()
        .has_headers(false)
        .flexible(true)
        .from_path(path)
        .map_err(|e| e.to_string())?;
    let mut rows = Vec::new();
    for rec in rdr.records() {
        let rec = rec.map_err(|e| e.to_string())?;
        rows.push(rec.iter().map(|s| s.to_string()).collect());
    }
    Ok(rows)
}

fn read_workbook(path: &str) -> Result<Vec<Vec<String>>, String> {
    let mut wb = open_workbook_auto(path).map_err(|e| e.to_string())?;
    let range = wb
        .worksheet_range_at(0)
        .ok_or("workbook has no sheets")?
        .map_err(|e| e.to_string())?;
    let mut rows = Vec::new();
    for row in range.rows() {
        rows.push(row.iter().map(|c| c.to_string()).collect());
    }
    Ok(rows)
}

fn read_table(path: &str) -> Result<Vec<Vec<String>>, String> {
    match extension(path).as_str() {
        "csv" => read_csv(path),
        _ => read_workbook(path),
    }
}

fn write_csv(rows: &[Vec<String>], out: &str) -> Result<(), String> {
    let mut wtr = csv::WriterBuilder::new()
        .flexible(true)
        .from_path(out)
        .map_err(|e| e.to_string())?;
    for row in rows {
        wtr.write_record(row).map_err(|e| e.to_string())?;
    }
    wtr.flush().map_err(|e| e.to_string())?;
    Ok(())
}

fn write_xlsx(rows: &[Vec<String>], out: &str) -> Result<(), String> {
    let mut book = Workbook::new();
    let sheet = book.add_worksheet();
    for (r, row) in rows.iter().enumerate() {
        for (c, val) in row.iter().enumerate() {
            sheet
                .write_string(r as u32, c as u16, val.as_str())
                .map_err(|e| e.to_string())?;
        }
    }
    book.save(out).map_err(|e| e.to_string())?;
    Ok(())
}

fn write_table(rows: &[Vec<String>], format: &str, out: &str) -> Result<(), String> {
    match format {
        "xlsx" => write_xlsx(rows, out),
        _ => write_csv(rows, out),
    }
}

fn dims(rows: &[Vec<String>]) -> (u32, u32) {
    let r = rows.len() as u32;
    let c = rows.iter().map(|x| x.len()).max().unwrap_or(0) as u32;
    (r, c)
}

/// Stack several CSV/Excel files into one. When `has_header` is set, the header
/// row of every file after the first is dropped.
#[tauri::command]
pub fn merge_sheets(
    paths: Vec<String>,
    has_header: bool,
    format: String,
    out: String,
) -> Result<SheetResult, String> {
    if paths.is_empty() {
        return Err("no files to merge".into());
    }
    let mut merged: Vec<Vec<String>> = Vec::new();
    for (i, path) in paths.iter().enumerate() {
        let mut rows = read_table(path).map_err(|e| format!("{}: {}", path, e))?;
        if has_header && i > 0 && !rows.is_empty() {
            rows.remove(0);
        }
        merged.extend(rows);
    }
    write_table(&merged, &format, &out)?;
    let (rows, cols) = dims(&merged);
    Ok(SheetResult { path: out, rows, cols })
}

/// Convert a single CSV/Excel file to CSV or XLSX.
#[tauri::command]
pub fn convert_sheet(path: String, format: String, out: String) -> Result<SheetResult, String> {
    let rows = read_table(&path).map_err(|e| format!("{}: {}", path, e))?;
    write_table(&rows, &format, &out)?;
    let (r, c) = dims(&rows);
    Ok(SheetResult { path: out, rows: r, cols: c })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn tmp(name: &str) -> String {
        std::env::temp_dir()
            .join(format!("transform-test-{}-{}", std::process::id(), name))
            .to_string_lossy()
            .into_owned()
    }

    #[test]
    fn csv_to_xlsx_roundtrip() {
        let csv = tmp("in.csv");
        std::fs::write(&csv, "a,b,c\n1,2,3\n4,5,6\n").unwrap();
        let xlsx = tmp("out.xlsx");
        let r = convert_sheet(csv.clone(), "xlsx".into(), xlsx.clone()).unwrap();
        assert_eq!((r.rows, r.cols), (3, 3));

        let back = read_workbook(&xlsx).unwrap();
        assert_eq!(back.len(), 3);
        assert_eq!(back[1][0], "1");

        for p in [&csv, &xlsx] {
            let _ = std::fs::remove_file(p);
        }
    }

    #[test]
    fn merge_drops_repeated_headers() {
        let a = tmp("a.csv");
        let b = tmp("b.csv");
        std::fs::write(&a, "name,age\nAda,30\n").unwrap();
        std::fs::write(&b, "name,age\nBob,25\n").unwrap();
        let out = tmp("merged.csv");

        let r = merge_sheets(vec![a.clone(), b.clone()], true, "csv".into(), out.clone()).unwrap();
        assert_eq!(r.rows, 3);

        let rows = read_csv(&out).unwrap();
        assert_eq!(rows.len(), 3);
        assert_eq!(rows[0], vec!["name", "age"]);
        assert_eq!(rows[2], vec!["Bob", "25"]);

        for p in [&a, &b, &out] {
            let _ = std::fs::remove_file(p);
        }
    }
}
