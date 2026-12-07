// Planilhas de exemplo no mesmo formato publicado pelo Google Planilhas
export const NOV = [
  "nov.-26\t\tFERIADO",
  "\t1/11\t2/11\t3/11\t4/11\t5/11\t30/11\t1/12",
  "\tdom\tseg\tter\tqua\tqui\tseg\tter",
  "PAMELA\tF\t6:00\tCXM\t6:00\t6:00\t6:00\t6:00",
  "GUSTAVO \tF\tF\t6:00\tF\tF\t6:00\t14:00",
  "",
  "\t\tCELSO NA PISTA"
].join("\n");

export const DEZ = [
  "dez.-26",
  "\t30/11\t1/12\t2/12\t3/12\t4/12\t5/12",
  "\tseg\tter\tqua\tqui\tsex\tsáb",
  "PAMELA\tF\t6:00\t6:00\t6:00\t6:00\tCXM",
  "GUSTAVO\tCXT\tF\tF\tF\tF\tF"
].join("\n");

export const MESES = [
  { id: "2026-11", nome: "Novembro de 2026", url: "fake://nov" },
  { id: "2026-12", nome: "Dezembro de 2026", url: "fake://dez" }
];
export const buscarFalso = async url => ({ "fake://nov": NOV, "fake://dez": DEZ })[url];
