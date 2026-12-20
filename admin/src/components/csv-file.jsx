import { FiDownload } from "react-icons/fi";
import { Button } from "./ui/button";
import { Input } from "./ui/input";

export default function CsvFile({
  name,
  header,
  examples,
  multiple = false,
  onChange,
}) {
  const csv = [header, ...examples, ""].join("\r\n");
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <label className="grid grow gap-1.5 text-sm font-semibold min-w-0">
          {multiple ? "Registration CSV files" : "CSV file"}
          <Input
            type="file"
            accept=".csv"
            multiple={multiple}
            onChange={(e) => onChange(Array.from(e.target.files))}
          />
        </label>
        <Button asChild variant="outline">
          <a
            download={name + ".csv"}
            href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv)}
          >
            <FiDownload /> Download template
          </a>
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        Replace the example rows before uploading.
      </p>
    </>
  );
}
