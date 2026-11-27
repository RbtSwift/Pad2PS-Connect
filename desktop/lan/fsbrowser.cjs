'use strict';

/**
 * Navegador de arquivos remoto (Fase 3).
 *
 * O Desktop expõe apenas a pasta pessoal do usuário: qualquer caminho é resolvido
 * e validado contra `os.homedir()` para impedir traversal (`../../etc`). É o mesmo
 * sandbox usado pelo gate de módulos do barramento LAN.
 */

const fs = require('fs');
const fsp = fs.promises;
const os = require('os');
const path = require('path');

const IMAGE = /\.(png|jpe?g|gif|webp|bmp|svg|heic|avif)$/i;
const VIDEO = /\.(mp4|mkv|mov|avi|webm|m4v|3gp)$/i;
const AUDIO = /\.(mp3|wav|flac|ogg|oga|m4a|aac|opus)$/i;
const DOC = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|odp|txt|md|rtf|csv)$/i;
const CODE = /\.(js|mjs|cjs|ts|tsx|jsx|py|java|kt|c|h|cpp|cs|go|rs|rb|php|sh|json|ya?ml|toml|xml|html?|css|sql)$/i;
const ARCHIVE = /\.(zip|tar|gz|xz|bz2|7z|rar|deb|rpm|flatpak|apk|iso)$/i;

function roots() {
  const home = os.homedir();
  const candidates = [
    {id: 'home', label: 'Início', path: home},
    {id: 'downloads', label: 'Downloads', path: path.join(home, 'Downloads')},
    {id: 'documents', label: 'Documentos', path: path.join(home, 'Documents')},
    {id: 'pictures', label: 'Imagens', path: path.join(home, 'Pictures')},
    {id: 'desktop', label: 'Área de Trabalho', path: path.join(home, 'Desktop')},
    {id: 'videos', label: 'Vídeos', path: path.join(home, 'Videos')},
  ];
  return candidates.filter((entry) => {
    try {
      return fs.statSync(entry.path).isDirectory();
    } catch {
      return false;
    }
  });
}

function kindOf(name, isDirectory) {
  if (isDirectory) return 'folder';
  if (IMAGE.test(name)) return 'image';
  if (VIDEO.test(name)) return 'video';
  if (AUDIO.test(name)) return 'audio';
  if (ARCHIVE.test(name)) return 'archive';
  if (CODE.test(name)) return 'code';
  if (DOC.test(name)) return 'document';
  return 'file';
}

/** Resolve um caminho do usuário dentro da pasta pessoal. */
function resolveSafe(input) {
  const home = os.homedir();
  const raw = String(input || '').trim() || home;
  const expanded = raw === '~' ? home : raw.replace(/^~(?=\/)/, home);
  const target = path.resolve(home, expanded);
  const relative = path.relative(home, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    const error = new Error('fora_da_raiz');
    error.code = 'outside_root';
    throw error;
  }
  return target;
}

async function list(dir) {
  const target = resolveSafe(dir);
  const stat = await fsp.stat(target);
  if (!stat.isDirectory()) {
    const error = new Error('nao_e_diretorio');
    error.code = 'not_a_directory';
    throw error;
  }
  const names = await fsp.readdir(target, {withFileTypes: true});
  const entries = [];
  for (const dirent of names.slice(0, 800)) {
    const full = path.join(target, dirent.name);
    let info = null;
    try {
      info = await fsp.stat(full);
    } catch {
      continue;
    }
    entries.push({
      name: dirent.name,
      path: full,
      type: info.isDirectory() ? 'dir' : 'file',
      kind: kindOf(dirent.name, info.isDirectory()),
      size: info.isDirectory() ? 0 : info.size,
      modifiedAt: info.mtime.toISOString(),
    });
  }
  entries.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'dir' ? -1 : 1;
    return a.name.localeCompare(b.name, 'pt-BR');
  });
  return {
    path: target,
    parent: target === os.homedir() ? null : path.dirname(target),
    roots: roots().map(({id, label, path: rootPath}) => ({id, label, path: rootPath})),
    entries,
  };
}

async function mkdir({path: dir, name}) {
  const parent = resolveSafe(dir);
  const clean = String(name || '').trim();
  if (!clean || clean.includes('/') || clean === '.' || clean === '..') {
    throw new Error('nome_invalido');
  }
  const target = path.join(parent, clean);
  await fsp.mkdir(target);
  return {path: target};
}

async function rename({path: source, name}) {
  const from = resolveSafe(source);
  const clean = String(name || '').trim();
  if (!clean || clean.includes('/') || clean === '.' || clean === '..') {
    throw new Error('nome_invalido');
  }
  const to = path.join(path.dirname(from), clean);
  await fsp.rename(from, to);
  return {from, path: to};
}

async function remove({path: target}) {
  const resolved = resolveSafe(target);
  if (resolved === os.homedir()) throw new Error('nao_pode_excluir_raiz');
  await fsp.rm(resolved, {recursive: true, force: false});
  return {path: resolved};
}

async function info({path: target}) {
  const resolved = resolveSafe(target);
  const stat = await fsp.stat(resolved);
  return {
    name: path.basename(resolved),
    path: resolved,
    type: stat.isDirectory() ? 'dir' : 'file',
    kind: kindOf(path.basename(resolved), stat.isDirectory()),
    size: stat.size,
    modifiedAt: stat.mtime.toISOString(),
  };
}

module.exports = {roots, list, mkdir, rename, remove, info, resolveSafe, kindOf};
