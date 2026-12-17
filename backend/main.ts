import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { NestExpressApplication } from "@nestjs/platform-express";
import {
  Module,
  Controller,
  Post,
  Req,
  Res,
  Body,
  BadRequestException,
} from "@nestjs/common";
import * as crypto from "node:crypto";
import { resolve } from "node:path";
const query = require("./database");
const port = Number(process.env.PORT || 3218);
function check(ok, message = "Check the entered details.") {
  if (!ok) throw new BadRequestException(message);
}
function field(value, required = true) {
  check(
    typeof value === "string" &&
      value.length <= 150 &&
      (!required || value.trim()),
  );
  return value.trim();
}
function cookie(req) {
  return req.headers.cookie?.match(/(?:^|; )clinic=([a-f0-9]+)/)?.[1];
}

@Controller()
class ClinicController {
  private sessions = new Map();
  private owner(req) {
    const session = this.sessions.get(cookie(req));
    return session?.expires > Date.now() ? session.doctorId : null;
  }
  private authorize(req, b) {
    const owner = this.owner(req);
    check(owner, "Session expired. Reload to sign in.");
    check(b.doctorId === owner, "Account changed. Reload the page.");
    return owner;
  }
  @Post("logout")
  logout(@Req() req) {
    this.sessions.delete(cookie(req));
    return {};
  }
  @Post("setup")
  setup(@Req() req, @Res({ passthrough: true }) res) {
    return this.authenticate(req, res, true);
  }
  @Post("login")
  login(@Req() req, @Res({ passthrough: true }) res) {
    return this.authenticate(req, res, false);
  }
  private authenticate(req, res, register) {
    const b = req.body;
    const token = cookie(req);
    const email = field(b.email).toLowerCase();
    check(
      typeof b.password === "string" &&
        b.password.length >= 8 &&
        b.password.length <= 256,
      "Use 8–256 characters for the password.",
    );
    const doctor = query("SELECT id,salt,hash FROM doctor WHERE email=?").get(
      email,
    );
    const salt = doctor?.salt || crypto.randomBytes(16).toString("hex");
    const hash = crypto.scryptSync(b.password, salt, 64);
    let doctorId = doctor?.id;
    if (register) {
      check(!doctor, "Email already registered. Sign in instead.");
      doctorId = query(
        "INSERT INTO doctor(name,email,specialty,salt,hash) VALUES(?,?,?,?,?)",
      ).run(
        field(b.name),
        email,
        field(b.specialty, false),
        salt,
        hash,
      ).lastInsertRowid;
    } else
      check(
        doctor && crypto.timingSafeEqual(hash, doctor.hash),
        "Incorrect email or password.",
      );
    const key = crypto.randomBytes(32).toString("hex");
    this.sessions.delete(token);
    this.sessions.set(key, { doctorId, expires: Date.now() + 8 * 3600000 });
    res.setHeader(
      "Set-Cookie",
      "clinic=" + key + "; HttpOnly; SameSite=Strict; Path=/",
    );
    return {};
  }

  @Post("profile")
  profile(@Req() req, @Body() b) {
    const owner = this.authorize(req, b);
    check(
      !query("SELECT id FROM doctor WHERE email=? AND id<>?").get(
        field(b.email).toLowerCase(),
        owner,
      ),
      "Email already registered.",
    );
    query("UPDATE doctor SET name=?,specialty=?,email=? WHERE id=?").run(
      field(b.name),
      field(b.specialty, false),
      field(b.email).toLowerCase(),
      owner,
    );
    return {};
  }

  @Post("patient")
  patient(@Req() req, @Body() b) {
    const owner = this.authorize(req, b);
    check(
      typeof b.name === "string" &&
        /^[\p{L}\p{M} .\u2019'-]+$/u.test(b.name) &&
        /\p{L}/u.test(b.name),
      "Enter a name with letters and no numbers.",
    );
    check(
      typeof b.age === "string" && /^\d{1,3}$/.test(b.age) && +b.age <= 100,
      "Enter a whole number from 0 to 100.",
    );
    check(
      typeof b.phone === "string" && (!b.phone || /^\d{10}$/.test(b.phone)),
      "Enter exactly 10 digits or leave phone blank.",
    );
    return {
      id: query(
        "INSERT INTO patients(name,age,phone,doctor_id) VALUES(?,?,?,?)",
      ).run(field(b.name), +b.age, field(b.phone, false), owner)
        .lastInsertRowid,
    };
  }

  @Post("medicine")
  medicine(@Req() req, @Body() b) {
    const owner = this.authorize(req, b);
    check(
      query("INSERT OR IGNORE INTO medicines(name) VALUES(?)").run(
        field(b.name),
      ).changes,
      "Medicine already exists.",
    );

    return {};
  }

  @Post("prescribe")
  prescribe(@Req() req, @Body() b) {
    const owner = this.authorize(req, b);

    check(
      query("SELECT id FROM patients WHERE id=? AND doctor_id=?").get(
        b.patient,
        owner,
      ),
    );
    check(Array.isArray(b.items) && b.items.length);
    const items = b.items.map((i) => {
      const med = query("SELECT name FROM medicines WHERE id=?").get(i.id);
      check(med);
      return [
        med.name,
        field(i.dose),
        field(i.frequency),
        field(i.duration),
        field(i.notes, false),
      ];
    });
    query("INSERT INTO prescriptions(patient,created,items) VALUES(?,?,?)").run(
      b.patient,
      new Date().toISOString(),
      JSON.stringify(items),
    );

    return {};
  }

  @Post("state")
  state(@Req() req) {
    const owner = this.owner(req);
    if (!owner) return { setup: !query("SELECT 1 FROM doctor LIMIT 1").get() };
    return {
      doctor: query(
        "SELECT id,name,email,specialty FROM doctor WHERE id=?",
      ).get(owner),
      patients: query(
        "SELECT * FROM patients WHERE doctor_id=? ORDER BY id DESC",
      ).all(owner),
      medicines: query("SELECT * FROM medicines ORDER BY name").all(),
      rx: query(
        "SELECT r.* FROM prescriptions r JOIN patients p ON p.id=r.patient WHERE p.doctor_id=? ORDER BY r.id DESC",
      ).all(owner),
    };
  }
}
@Module({ controllers: [ClinicController] })
class ClinicModule {}

async function start() {
  const app = await NestFactory.create<NestExpressApplication>(ClinicModule);
  app.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Frame-Options", "DENY");
    const host = req.headers.host;
    if (
      !["localhost:" + port, "127.0.0.1:" + port].includes(host) ||
      (req.method === "POST" &&
        (req.headers["content-type"] !== "application/json" ||
          (req.headers.origin && req.headers.origin !== "http://" + host)))
    ) {
      return res.status(400).json({ message: "Invalid request" });
    }
    next();
  });
  app.useStaticAssets(resolve(__dirname, "../out"));
  await app.listen(port, "127.0.0.1");
  console.log("Clinic running at http://127.0.0.1:" + port);
  return app;
}
export const ready = start();
