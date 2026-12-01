import { useEffect, useState } from "react";
import {
  importResourceRecords,
  listResources,
  previewResourceCsv,
} from "../services/resourceService";

const resourceTypes = {
  employees: {
    label: "Employees",
    idField: "employee_id",
    fields: [
      "employee_id",
      "employee_name",
      "job_role",
      "department",
      "skills",
      "assigned_area",
      "shift",
      "shift_time",
      "availability_status",
      "experience_years",
      "joining_date",
    ],
    columns: [
      ["employee_id", "Employee ID"],
      ["employee_name", "Name"],
      ["job_role", "Role"],
      ["department", "Department"],
      ["assigned_area", "Area"],
      ["shift", "Shift"],
      ["availability_status", "Availability"],
    ],
  },
  machines: {
    label: "Machines",
    idField: "machine_id",
    fields: [
      "machine_id",
      "machine_code",
      "machine_type",
      "department",
      "assigned_area",
      "machine_status",
      "rated_capacity_units_per_shift",
      "actual_output_units_last_shift",
      "installation_date",
      "last_maintenance_date",
      "maintenance_priority",
    ],
    columns: [
      ["machine_id", "Machine ID"],
      ["machine_code", "Machine code"],
      ["machine_type", "Type"],
      ["department", "Department"],
      ["assigned_area", "Area"],
      ["machine_status", "Status"],
      ["maintenance_priority", "Maintenance"],
    ],
  },
};

function downloadTemplate(kind) {
  const { fields } = resourceTypes[kind];
  const csv = `${fields.join(",")}\r\n`;
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = `garment_factory_${kind}_template.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

function localDateString() {
  const date = new Date();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function createEmployeeDraft() {
  return {
    employee_id: "",
    employee_name: "",
    job_role: "",
    department: "",
    skills: "",
    assigned_area: "",
    shift: "",
    shift_time: "",
    availability_status: "Available",
    experience_years: "0",
    joining_date: localDateString(),
  };
}

const employeeFormFields = [
  ["employee_id", "Employee ID", "text", 80],
  ["employee_name", "Full name", "text", 200],
  ["job_role", "Job role", "text", 120],
  ["department", "Department", "text", 120],
  ["skills", "Skills", "text", 1000],
  ["assigned_area", "Assigned area", "text", 120],
  ["shift", "Shift", "text", 80],
  ["shift_time", "Shift time", "text", 80],
  ["availability_status", "Availability", "text", 80],
  ["experience_years", "Experience (years)", "number"],
  ["joining_date", "Joining date", "date"],
];

export default function ResourceManagement({
  onBack,
  backLabel = "← All components",
  embedded = false,
}) {
  const [kind, setKind] = useState("employees");
  const [records, setRecords] = useState([]);
  const [employeeDrafts, setEmployeeDrafts] = useState(() => [
    createEmployeeDraft(),
  ]);
  const [preview, setPreview] = useState(null);
  const [fileName, setFileName] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(false);

  const resource = resourceTypes[kind];

  async function refreshRecords(selectedKind = kind) {
    setLoading(true);
    setError("");
    try {
      setRecords(await listResources(selectedKind));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setPreview(null);
    setFileName("");
    setMessage("");
    refreshRecords(kind);
  }, [kind]);

  async function selectFile(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    setPreview(null);
    setMessage("");
    setError("");
    setFileName("");
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".csv")) {
      setError("Choose a CSV file. Excel workbooks must be saved as CSV first.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("The CSV file exceeds the 5 MB limit.");
      return;
    }

    setLoading(true);
    try {
      const csvText = await file.text();
      const result = await previewResourceCsv(kind, csvText);
      setFileName(file.name);
      setPreview(result);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  async function confirmImport() {
    if (!preview?.records.length) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await importResourceRecords(kind, preview.records);
      const skipped = result.skipped_ids.length;
      setMessage(
        `${result.imported_count} ${resource.label.toLowerCase()} imported` +
          (skipped ? `; ${skipped} duplicate IDs skipped.` : "."),
      );
      setPreview(null);
      setFileName("");
      await refreshRecords(kind);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  function updateEmployeeDraft(index, field, value) {
    setEmployeeDrafts((current) =>
      current.map((employee, employeeIndex) =>
        employeeIndex === index ? { ...employee, [field]: value } : employee,
      ),
    );
  }

  async function registerEmployees(event) {
    event.preventDefault();
    const employeeIds = employeeDrafts.map((employee) =>
      employee.employee_id.trim(),
    );
    if (new Set(employeeIds).size !== employeeIds.length) {
      setError("Each employee must have a unique Employee ID.");
      setMessage("");
      return;
    }

    setLoading(true);
    setError("");
    setMessage("");
    try {
      const result = await importResourceRecords(
        "employees",
        employeeDrafts.map((employee) => ({
          ...employee,
          employee_id: employee.employee_id.trim(),
          experience_years: Number(employee.experience_years),
        })),
      );
      const skipped = result.skipped_ids.length;
      setMessage(
        `${result.imported_count} employee(s) added` +
          (skipped ? `; ${skipped} existing ID(s) skipped.` : "."),
      );
      setEmployeeDrafts([createEmployeeDraft()]);
      await refreshRecords("employees");
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <section
      className={`resource-manager${embedded ? " embedded-resource-manager" : ""}`}
    >
      <header className="resource-manager-header">
        <button type="button" className="resource-back-button" onClick={onBack}>
          {backLabel}
        </button>
        <span className="resource-manager-kicker">FACTORY SETUP</span>
        <h1>Employees &amp; machines</h1>
        <p>Register new employees together or import factory resources from CSV.</p>
      </header>

      <section className="resource-import-card">
        <div className="resource-tabs" role="tablist" aria-label="Resource type">
          {Object.entries(resourceTypes).map(([type, item]) => (
            <button
              key={type}
              type="button"
              role="tab"
              aria-selected={kind === type}
              className={kind === type ? "active" : ""}
              onClick={() => setKind(type)}
            >
              {item.label}
              <span>{kind === type ? records.length : ""}</span>
            </button>
          ))}
        </div>

        <div className="resource-upload-body">
          {kind === "employees" && (
            <section className="employee-batch">
              <div className="employee-batch-heading">
                <div>
                  <h2>Register new employees</h2>
                  <p>
                    Enter details for each new hire, then save the whole group
                    together.
                  </p>
                </div>
                <span>{employeeDrafts.length} employee(s)</span>
              </div>
              <form onSubmit={registerEmployees}>
                <div className="employee-batch-list">
                  {employeeDrafts.map((employee, index) => (
                    <fieldset className="employee-entry" key={index}>
                      <legend>Employee {index + 1}</legend>
                      {employeeDrafts.length > 1 && (
                        <button
                          type="button"
                          className="employee-remove-button"
                          onClick={() =>
                            setEmployeeDrafts((current) =>
                              current.filter(
                                (_, employeeIndex) => employeeIndex !== index,
                              ),
                            )
                          }
                          disabled={loading}
                          aria-label={`Remove employee ${index + 1}`}
                        >
                          Remove
                        </button>
                      )}
                      <div className="employee-entry-fields">
                        {employeeFormFields.map(
                          ([field, label, type, maxLength]) => (
                            <label key={field}>
                              {label}
                              <input
                                type={type}
                                value={employee[field]}
                                onChange={(event) =>
                                  updateEmployeeDraft(
                                    index,
                                    field,
                                    event.target.value,
                                  )
                                }
                                required
                                min={type === "number" ? 0 : undefined}
                                max={type === "number" ? 80 : undefined}
                                step={type === "number" ? 1 : undefined}
                                maxLength={maxLength}
                                disabled={loading}
                              />
                            </label>
                          ),
                        )}
                      </div>
                    </fieldset>
                  ))}
                </div>
                <div className="employee-batch-actions">
                  <button
                    type="button"
                    className="resource-template-button"
                    onClick={() =>
                      setEmployeeDrafts((current) => [
                        ...current,
                        createEmployeeDraft(),
                      ])
                    }
                    disabled={loading || employeeDrafts.length >= 10000}
                  >
                    + Add another employee
                  </button>
                  <button
                    type="submit"
                    className="resource-import-button"
                    disabled={loading}
                  >
                    Save {employeeDrafts.length} employee(s)
                  </button>
                </div>
              </form>
            </section>
          )}

          <div className="resource-upload-copy">
            <div>
              <h2>Upload {resource.label.toLowerCase()} CSV</h2>
              <p>
                Select your CSV to validate it first. You can review accepted
                rows and errors before importing.
              </p>
            </div>
            <button
              type="button"
              className="resource-template-button"
              onClick={() => downloadTemplate(kind)}
            >
              Download CSV template
            </button>
          </div>
          <label className="resource-file-picker">
            <input
              type="file"
              accept=".csv,text/csv"
              onChange={selectFile}
              disabled={loading}
            />
            <strong>Choose a CSV file</strong>
            <span>CSV format · up to 5 MB · max 10,000 rows</span>
          </label>

          {fileName && preview && (
            <div className="resource-preview" aria-live="polite">
              <div className="resource-preview-heading">
                <div>
                  <strong>{fileName}</strong>
                  <span>
                    {preview.records.length} ready to import
                    {preview.errors.length
                      ? ` · ${preview.errors.length} row(s) need attention`
                      : ""}
                  </span>
                </div>
                <button
                  type="button"
                  className="resource-import-button"
                  onClick={confirmImport}
                  disabled={loading || preview.records.length === 0}
                >
                  Import valid rows
                </button>
              </div>
              {preview.records.length > 0 && (
                <div className="resource-table-scroll">
                  <table>
                    <thead>
                      <tr>
                        {resource.columns.map(([, label]) => (
                          <th key={label}>{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {preview.records.slice(0, 5).map((record) => (
                        <tr key={record[resource.idField]}>
                          {resource.columns.map(([field]) => (
                            <td key={field}>{record[field]}</td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {preview.records.length > 5 && (
                    <small>
                      Showing 5 of {preview.records.length} valid rows.
                    </small>
                  )}
                </div>
              )}
              {preview.errors.length > 0 && (
                <ul className="resource-row-errors">
                  {preview.errors.slice(0, 10).map((item) => (
                    <li key={`${item.row}-${item.message}`}>
                      Row {item.row}: {item.message}
                    </li>
                  ))}
                  {preview.errors.length > 10 && (
                    <li>And {preview.errors.length - 10} more row errors.</li>
                  )}
                </ul>
              )}
            </div>
          )}

          {loading && (
            <p className="resource-loading" role="status">
              Working…
            </p>
          )}
          {error && (
            <p className="resource-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="resource-success" role="status">
              {message}
            </p>
          )}
          <p className="resource-storage-note">
            This demo keeps imported records in backend memory. They are cleared
            when the backend restarts.
          </p>
        </div>
      </section>

      <section className="resource-records-card">
        <div className="resource-records-heading">
          <div>
            <h2>{resource.label}</h2>
            <p>{records.length} records currently loaded</p>
          </div>
          <button
            type="button"
            className="resource-template-button"
            onClick={() => refreshRecords()}
            disabled={loading}
          >
            Refresh
          </button>
        </div>
        {records.length === 0 ? (
          <p className="resource-empty">
            {loading ? "Loading records…" : `No ${resource.label.toLowerCase()} imported yet.`}
          </p>
        ) : (
          <div className="resource-table-scroll">
            <table>
              <thead>
                <tr>
                  {resource.columns.map(([, label]) => (
                    <th key={label}>{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {records.map((record) => (
                  <tr key={record[resource.idField]}>
                    {resource.columns.map(([field]) => (
                      <td key={field}>{record[field]}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </section>
  );
}
