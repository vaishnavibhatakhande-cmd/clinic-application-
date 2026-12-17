"use client";
import { useState, useEffect, useRef } from "react";

const brand = (
  <div className="brand">
    <span className="logo">+</span> Leaf Clinic
  </div>
);
async function api(path, body = {}) {
  const response = await fetch("/" + path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const result = await response.json();
  if (!response.ok)
    throw Error(result.message || result.error || "Request failed");
  return result;
}

function Field({ label, accept, ...props }) {
  const previous = useRef("");
  function filter(e) {
    if (!accept) return;
    if (accept.test(e.target.value)) previous.current = e.target.value;
    else e.target.value = previous.current;
  }
  return (
    <label>
      {label}
      <input required maxLength={150} {...props} onInput={filter} />
    </label>
  );
}
function Profile({ doctor = {} }) {
  return (
    <>
      <Field
        name="name"
        label="Doctor’s full name"
        defaultValue={doctor.name}
      />
      <Field
        name="specialty"
        label="Specialty (optional)"
        required={false}
        defaultValue={doctor.specialty}
      />
      <Field
        name="email"
        label="Email"
        type="email"
        defaultValue={doctor.email}
      />
    </>
  );
}
function Prescription({ medicines }) {
  const [lines, set] = useState([0]);
  return (
    <>
      {lines.map((id) => (
        <fieldset key={id}>
          <label>
            Medicine
            <select name="id" required>
              <option value="">Select medicine</option>
              {medicines.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
          <div className="grid">
            <Field name="dose" label="Strength and dose with units" />
            <Field name="frequency" label="Frequency" />
            <Field name="duration" label="Duration" />
            <Field
              name="notes"
              label="Instructions (optional)"
              required={false}
            />
          </div>
          {id !== 0 && (
            <button
              type="button"
              onClick={() => set(lines.filter((n) => n !== id))}
            >
              Remove
            </button>
          )}
        </fieldset>
      ))}
      <button type="button" onClick={() => set([...lines, lines.at(-1) + 1])}>
        ＋ Another medicine
      </button>
    </>
  );
}
function Modal({ title, close, children }) {
  const dialog = useRef(null);
  useEffect(() => {
    dialog.current.showModal();
  }, []);
  return (
    <dialog ref={dialog} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button className="link" aria-label="Close" onClick={close}>
          ✕
        </button>
      </div>
      {children}
    </dialog>
  );
}
function History({ records }) {
  if (!records.length)
    return <p className="card empty">No prescriptions yet.</p>;
  return records.map((r) => (
    <section className="card" key={r.id}>
      <b>{new Date(r.created).toLocaleString()}</b>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              {[
                "Medicine",
                "Dose",
                "Frequency",
                "Duration",
                "Instructions",
              ].map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {JSON.parse(r.items).map((line, i) => (
              <tr key={i}>
                {line.map((v, j) => (
                  <td key={j}>{v || "—"}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  ));
}

export default function Clinic() {
  const [data, set] = useState(null),
    [register, toggle] = useState(false);
  const [page, navigate] = useState("Patients"),
    [selected, select] = useState(null);
  const [modal, open] = useState(""),
    [search, filter] = useState("");
  const [error, warn] = useState(""),
    [busy, lock] = useState(false);
  useEffect(() => {
    api("state")
      .then(set)
      .catch((e) => warn(e.message));
  }, []);
  function go(view, id = null) {
    navigate(view);
    select(id);
    filter("");
    warn("");
    open("");
  }
  async function save(path, body) {
    lock(true);
    warn("");
    try {
      const result = await api(path, { ...body, doctorId: data.doctor?.id });
      const next = await api("state");
      set(next);
      toggle(false);
      if (next.doctor?.id !== data.doctor?.id) go("Patients");
      else go(page, result.id ?? selected);
    } catch (e) {
      warn(e.message);
    } finally {
      lock(false);
    }
  }
  function form(path, button, children) {
    function submit(e) {
      e.preventDefault();
      const fields = new FormData(e.currentTarget);
      const items = fields
        .getAll("id")
        .map((id, i) =>
          Object.fromEntries(
            ["id", "dose", "frequency", "duration", "notes"].map((k) => [
              k,
              fields.getAll(k)[i],
            ]),
          ),
        );
      save(
        path,
        items.length
          ? { patient: selected, items }
          : Object.fromEntries(fields),
      );
    }
    return (
      <form key={path} onSubmit={submit}>
        {children}
        <div className="error" role="alert">
          {error}
        </div>
        <button disabled={busy} className="primary">
          {button}
        </button>
      </form>
    );
  }
  if (!data) return <main>{error || "Opening Leaf Clinic…"}</main>;
  const { doctor, patients, medicines, rx } = data;
  if (!doctor) {
    const setup = register || data.setup;
    return (
      <main className="auth card">
        {brand}
        <h1>{setup ? "Create doctor profile" : "Welcome back"}</h1>
        {form(
          setup ? "setup" : "login",
          setup ? "Create profile" : "Sign in",
          <>
            {setup ? (
              <Profile />
            ) : (
              <Field type="email" label="Email" name="email" />
            )}
            <Field
              type="password"
              name="password"
              label={setup ? "Password (8 or more characters)" : "Password"}
              minLength={8}
              maxLength={256}
            />
          </>,
        )}
        {!data.setup && (
          <button
            className="link"
            onClick={() => {
              toggle(!register);
              warn("");
            }}
          >
            {register ? "Back to sign in" : "Create doctor account"}
          </button>
        )}
      </main>
    );
  }
  const patient = patients.find((p) => p.id === selected);
  const directory = page === "Patients",
    noun = directory ? "patient" : "medicine";
  const list = directory ? patients : medicines;
  const rows = list.filter((r) =>
    (r.name + " " + (r.phone || ""))
      .toLowerCase()
      .includes(search.trim().toLowerCase()),
  );
  return (
    <>
      <header>
        {brand}
        <nav>
          {["Patients", "Medicines", "Profile"].map((p) => (
            <button
              key={p}
              className={page === p ? "active" : ""}
              onClick={() => go(p)}
            >
              {p}
            </button>
          ))}
        </nav>
        <div>
          <b>{doctor.name}</b>{" "}
          <button className="link" onClick={() => save("logout", {})}>
            Sign out
          </button>
        </div>
      </header>
      <main>
        {page === "Profile" ? (
          <>
            <h1>Doctor profile</h1>
            <section className="card">
              {form("profile", "Save changes", <Profile doctor={doctor} />)}
            </section>
          </>
        ) : patient ? (
          <>
            <button className="link" onClick={() => go("Patients")}>
              ← All patients
            </button>
            <section className="card row">
              <div>
                <h1>{patient.name}</h1>
                <p>
                  Patient #{patient.id} · Age {patient.age} ·{" "}
                  {patient.phone || "No phone"}
                </p>
              </div>
              <button
                className="primary"
                onClick={() => open("New prescription")}
              >
                ＋ New prescription
              </button>
            </section>
            <h2>Prescription history</h2>
            <History records={rx.filter((r) => r.patient === selected)} />
          </>
        ) : (
          <>
            <div className="row">
              <h1>{page}</h1>
              <button className="primary" onClick={() => open("Add " + noun)}>
                ＋ Add {noun}
              </button>
            </div>
            <section className="card">
              <div className="row">
                <b>
                  {directory ? "Patient directory" : "Medicine catalogue"}{" "}
                  <span className="tag">{list.length}</span>
                </b>
                <input
                  className="search"
                  type="search"
                  placeholder={
                    directory ? "Search by name or phone" : "Search medicines"
                  }
                  value={search}
                  onChange={(e) => filter(e.target.value)}
                />
              </div>
              {!rows.length ? (
                <p className="empty">
                  {search
                    ? "No matches found."
                    : "Add your first patient to get started."}
                </p>
              ) : (
                <div className="scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>{directory ? "Patient" : "Medicine name"}</th>
                        {directory && (
                          <>
                            <th>Age</th>
                            <th>Phone</th>
                          </>
                        )}
                        <th />
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((r) => (
                        <tr key={r.id}>
                          <td>
                            <span className="avatar">
                              {r.name[0].toUpperCase()}
                            </span>
                            <b>{r.name}</b>
                          </td>
                          {directory ? (
                            <>
                              <td>{r.age}</td>
                              <td>{r.phone || "—"}</td>
                              <td>
                                <button onClick={() => go(page, r.id)}>
                                  Open record →
                                </button>
                              </td>
                            </>
                          ) : (
                            <td>
                              <span className="tag">Available</span>
                            </td>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
        {error && !modal && page !== "Profile" && (
          <p className="error">{error}</p>
        )}
        {modal && (
          <Modal
            title={modal}
            close={() => {
              open("");
              warn("");
            }}
          >
            {patient
              ? form(
                  "prescribe",
                  "Save prescription",
                  <>
                    <b>{patient.name}</b>
                    <Prescription medicines={medicines} />
                  </>,
                )
              : directory
                ? form(
                    "patient",
                    "Save patient",
                    <>
                      <Field
                        name="name"
                        label="Full name"
                        accept={/^[\p{L}\p{M} .’'-]*$/u}
                      />
                      <Field
                        name="age"
                        label="Age in years (0–100)"
                        inputMode="numeric"
                        accept={/^(?:\d{0,2}|100)$/}
                      />
                      <Field
                        name="phone"
                        label="Phone (optional, 10 digits)"
                        type="tel"
                        inputMode="numeric"
                        required={false}
                        pattern="[0-9]{10}"
                        title="Enter exactly 10 digits"
                        accept={/^\d{0,10}$/}
                      />
                    </>,
                  )
                : form(
                    "medicine",
                    "Save medicine",
                    <Field
                      name="name"
                      label="Medicine name, strength and form"
                    />,
                  )}
          </Modal>
        )}
      </main>
    </>
  );
}
