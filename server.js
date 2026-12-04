import express from "express";
import path from "path";
import fs from "fs/promises";
import { existsSync } from "fs";
import { spawn } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "workspace");
const PORT = Number(process.env.PORT || 8000);
const app = express();
app.use(express.json({ limit: "5mb" }));
app.use(express.static(path.join(__dirname, "public")));

function safePath(rel = "") {
  const target = path.resolve(ROOT, String(rel).replace(/^[/\\]+/, ""));
  if (target !== ROOT && !target.startsWith(ROOT + path.sep)) {
    const err = new Error("Invalid path"); err.status = 400; throw err;
  }
  return target;
}
async function tree(dir = ROOT, rel = "") {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const out = [];
  for (const e of entries.sort((a,b) => (b.isDirectory()-a.isDirectory()) || a.name.localeCompare(b.name))) {
    if (e.name === "node_modules" || e.name === ".git") continue;
    const childRel = rel ? `${rel}/${e.name}` : e.name;
    const item = { name:e.name, path:childRel, type:e.isDirectory() ? "folder" : "file" };
    if (e.isDirectory()) item.children = await tree(path.join(dir,e.name), childRel);
    out.push(item);
  }
  return out;
}
app.get("/api/tree", async (_req,res) => {
  try { res.json(await tree()); } catch(e) { res.status(500).json({error:e.message}); }
});
app.get("/api/file", async (req,res) => {
  try {
    const p = safePath(req.query.path);
    const st = await fs.stat(p);
    if (!st.isFile()) return res.status(400).json({error:"Not a file"});
    res.json({ content: await fs.readFile(p,"utf8"), path:req.query.path });
  } catch(e) { res.status(e.status || 404).json({error:e.message}); }
});
app.post("/api/file", async (req,res) => {
  try {
    const { path:rel, content="" } = req.body || {};
    if (!rel) return res.status(400).json({error:"File path required"});
    const p = safePath(rel);
    await fs.mkdir(path.dirname(p), {recursive:true});
    await fs.writeFile(p, String(content), "utf8");
    res.json({ok:true});
  } catch(e) { res.status(e.status || 500).json({error:e.message}); }
});
app.post("/api/folder", async (req,res) => {
  try {
    if (!req.body?.path) return res.status(400).json({error:"Folder path required"});
    await fs.mkdir(safePath(req.body.path), {recursive:true});
    res.json({ok:true});
  } catch(e) { res.status(e.status || 500).json({error:e.message}); }
});
app.delete("/api/item", async (req,res) => {
  try {
    const p = safePath(req.query.path);
    if (p === ROOT) return res.status(400).json({error:"Cannot delete workspace root"});
    await fs.rm(p,{recursive:true,force:false});
    res.json({ok:true});
  } catch(e) { res.status(e.status || 500).json({error:e.message}); }
});
app.post("/api/rename", async (req,res) => {
  try {
    const from = safePath(req.body?.from), to = safePath(req.body?.to);
    if (from === ROOT || to === ROOT) return res.status(400).json({error:"Invalid rename"});
    await fs.mkdir(path.dirname(to),{recursive:true});
    await fs.rename(from,to);
    res.json({ok:true});
  } catch(e) { res.status(e.status || 500).json({error:e.message}); }
});
app.post("/api/run-php", async (req,res) => {
  try {
    const rel = req.body?.path;
    if (!rel || !rel.toLowerCase().endsWith(".php")) return res.status(400).json({error:"Select a .php file first"});
    const file = safePath(rel);
    if (!existsSync(file)) return res.status(404).json({error:"File not found"});
    const child = spawn("php", [file], { cwd:path.dirname(file), windowsHide:true });
    let output = "", errors = "", timedOut = false;
    const timer = setTimeout(() => { timedOut=true; child.kill(); }, 8000);
    child.stdout.on("data", d => output += d.toString());
    child.stderr.on("data", d => errors += d.toString());
    child.on("error", err => {
      clearTimeout(timer);
      res.status(500).json({error:"PHP CLI could not start. Install PHP and add php.exe to PATH.", details:err.message});
    });
    child.on("close", code => {
      clearTimeout(timer);
      res.json({output, errors, code, timedOut});
    });
  } catch(e) { res.status(e.status || 500).json({error:e.message}); }
});
app.get("/api/health", (_req,res) => res.json({ok:true, workspace:ROOT}));
app.listen(PORT, () => console.log(`RXP CODE STUDIO running at http://localhost:${PORT}`));
