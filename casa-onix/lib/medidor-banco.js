// So mede: anota consulta ao banco que passa de 1s e
// travada do servidor. So nomes e numeros, nunca texto.
const { Armario } = require("./armario");
const LENTO_MS = 1000;
const linha = (d) => console.log(
  "[diamante-black][banco-lento] " + JSON.stringify(d));

function cronometrar(col, op, fn) {
  return async function (...args) {
    const inicio = Date.now();
    const r = await fn.apply(this, args);
    const ms = Date.now() - inicio;
    if (ms >= LENTO_MS) linha({ col, op, ms,
      itens: Array.isArray(r) ? r.length : undefined });
    return r;
  };
}

const colAntes = Armario.prototype.col;
Armario.prototype.col = function (nome) {
  const c = colAntes.call(this, nome);
  for (const op of ["findOne", "countDocuments", "insertOne",
    "insertMany", "updateOne", "replaceOne", "deleteOne"])
    if (c[op]) c[op] = cronometrar(nome, op, c[op].bind(c));
  for (const op of ["find", "aggregate"]) {
    if (!c[op]) continue;
    const abrir = c[op].bind(c);
    c[op] = (...args) => {
      const cursor = abrir(...args);
      if (cursor.toArray) cursor.toArray =
        cronometrar(nome, op, cursor.toArray.bind(cursor));
      return cursor;
    };
  }
  return c;
};

// Servidor parado (CPU cheia): o relogio atrasa.
let antes = Date.now();
setInterval(() => {
  const atraso = Date.now() - antes - 1000;
  antes = Date.now();
  if (atraso >= LENTO_MS) linha({ op: "servidor-travado",
    ms: atraso });
}, 1000).unref();
