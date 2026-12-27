"use strict";
// Schnellauswahl fürs Tagebuch: übliche Portionen für alles, was zwischendurch dazukommt.
// [Name, Portion, kcal, Eiweiß g, Fett g, Kohlenhydrate g, Alkohol g] – gerundete Durchschnittswerte je Portion.
const SCHNELL = [
  { g: "alkohol", n: "Alkohol", e: "🍺", x: [
    ["Bier (Pils)", "0,33 l", 140, 1.6, 0, 10, 13], ["Bier (Pils)", "0,5 l", 212, 2.5, 0, 15.5, 19.5],
    ["Weizenbier", "0,5 l", 225, 2.5, 0, 16, 21], ["Radler", "0,5 l", 205, 1.2, 0, 31, 10],
    ["Rotwein", "0,2 l", 145, 0.2, 0, 4.5, 19], ["Weißwein, trocken", "0,2 l", 140, 0.2, 0, 3, 18.5],
    ["Sekt", "0,1 l", 80, 0.2, 0, 3.5, 9], ["Aperol Spritz", "1 Glas", 170, 0.1, 0, 18, 14],
    ["Gin Tonic", "1 Glas", 190, 0, 0, 17, 16], ["Longdrink mit Cola", "1 Glas", 195, 0, 0, 21, 16],
    ["Schnaps", "2 cl", 45, 0, 0, 0, 6.3], ["Likör", "2 cl", 60, 0, 0, 6.5, 4.5],
    ["Glühwein", "0,2 l", 200, 0.2, 0, 23, 15], ["Bier, alkoholfrei", "0,5 l", 125, 2, 0, 27, 1],
  ] },
  { g: "suess", n: "Süßes & süße Getränke", e: "🍰", x: [
    ["Sahnetorte", "1 Stück", 400, 5.5, 26, 36, 0], ["Käsekuchen", "1 Stück", 340, 10, 18, 34, 0],
    ["Obstkuchen vom Blech", "1 Stück", 250, 4, 8, 40, 0], ["Marmorkuchen", "1 Stück", 285, 4.5, 15, 33, 0],
    ["Muffin", "1 Stück", 380, 5, 19, 47, 0], ["Berliner", "1 Stück", 240, 5, 10, 32, 0],
    ["Schokolade", "4 Stückchen", 134, 1.8, 7.8, 14, 0], ["Schokoriegel", "1 Riegel", 245, 4, 12, 30, 0],
    ["Kekse", "3 Stück", 145, 1.8, 6.5, 19.5, 0], ["Gummibärchen", "1 Handvoll", 103, 2, 0, 23, 0],
    ["Eis", "1 Kugel", 110, 2, 5, 14, 0], ["Lebkuchen", "1 Stück", 170, 2.8, 6, 26, 0],
    ["Croissant", "1 Stück", 245, 4.8, 13.5, 25, 0], ["Cola oder Limo", "0,33 l", 139, 0, 0, 35, 0],
    ["Saft", "0,2 l", 90, 1, 0, 20, 0], ["Kakao", "1 Becher", 180, 7, 7, 22, 0],
  ] },
  { g: "unterwegs", n: "Knabbern & Imbiss", e: "🍟", x: [
    ["Chips", "1 Handvoll", 160, 1.8, 10, 15, 0], ["Erdnüsse, gesalzen", "1 Handvoll", 180, 7.8, 15, 3.3, 0],
    ["Salzstangen", "1 Handvoll", 115, 3, 1, 23, 0], ["Pommes mit Mayo", "1 Portion", 560, 6, 34, 56, 0],
    ["Currywurst", "1 Portion", 480, 19, 36, 19, 0], ["Bratwurst im Brötchen", "1 Stück", 490, 20, 31, 31, 0],
    ["Döner im Brot", "1 Stück", 700, 34, 32, 66, 0], ["Pizza Margherita", "1 Pizza", 850, 34, 30, 108, 0],
    ["Pizza Salami", "1 Pizza", 980, 41, 42, 107, 0], ["Cheeseburger", "1 Stück", 305, 16, 13, 31, 0],
    ["Belegtes Brötchen", "1 Stück", 310, 13, 13, 34, 0], ["Kartoffelsalat mit Mayo", "1 Portion", 330, 5, 20, 31, 0],
    ["Nudelsalat", "1 Portion", 420, 9, 23, 43, 0], ["Grillsteak (Nacken)", "1 Stück", 390, 32, 29, 0.5, 0],
    ["Buffet oder Festessen", "1 Teller", 900, 38, 45, 80, 0],
  ] },
  { g: "lebensmittel", n: "Alltag", e: "🥪", x: [
    ["Brötchen", "1 Stück", 140, 4.8, 0.8, 28, 0], ["Vollkornbrot", "1 Scheibe", 105, 3.8, 0.7, 19, 0],
    ["Butter", "1 Portion (10 g)", 74, 0.1, 8.3, 0.1, 0], ["Käse", "1 Scheibe", 108, 7.5, 8.6, 0.1, 0],
    ["Gekochter Schinken", "2 Scheiben", 45, 8, 1.2, 0.4, 0], ["Marmelade", "1 TL", 25, 0, 0, 6, 0],
    ["Ei", "1 Stück", 73, 6.6, 5, 0.4, 0], ["Skyr natur", "1 Becher (150 g)", 95, 16.5, 0.3, 6, 0],
    ["Magerquark", "150 g", 100, 18, 0.4, 6, 0], ["Haferflocken", "50 g", 185, 6.8, 3.5, 29, 0],
    ["Banane", "1 Stück", 107, 1.3, 0.2, 24, 0], ["Apfel", "1 Stück", 81, 0.5, 0.3, 18, 0],
    ["Proteinshake mit Wasser", "30 g Pulver", 114, 23, 1.6, 2.1, 0], ["Proteinriegel", "1 Riegel", 200, 20, 7, 16, 0],
    ["Milchkaffee", "1 Tasse", 65, 4.5, 2.2, 6.4, 0], ["Cappuccino", "1 Tasse", 50, 3.4, 1.7, 5, 0],
  ] },
];
