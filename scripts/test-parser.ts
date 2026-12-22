import * as XLSX from "xlsx";
import { parseWorkbook } from "../src/lib/excelParser";
import { parseImageFileName } from "../src/lib/imageFileName";
import { findBestMatch } from "../src/lib/imageMatching";

function buildSampleWorkbookBuffer(): ArrayBuffer {
  const rows: unknown[][] = [
    ["故事演講家_升小銜接精英班_人物故事寫作進度追蹤表-v4"],
    [],
    ["科學與發明家"],
    [],
    ["（本頁為統計資料，不應被解析）"],
    ["人物統計", "9", "故事統計", "22", "總句數", "88"],
    ["細分類別", "人物名稱（中英文名）", "故事標題", "起承轉合"],
    ["科學家（氣象學）", "盧克・霍華德 (Luke Howard)", "幫天空的雲改名字", "起：有一日，Luke Howard 抬頭望天，發現大家都不懂得分辨不同的雲。"],
    ["", "", "", "承：然後，他每天細心觀察雲的形狀和高度並記下來。"],
    ["", "", "", "轉：嘩！太犀利啦！他為雲朵起了積雲、層雲等清楚的名字！"],
    ["", "", "", "合：最後，大家只要看懂雲和天氣符號，就能預測天氣變化。"],
    ["", "", "另一個故事", "起：有一日，他開始新的實驗。"],
    ["", "", "", "承：然後，他記錄每一個細節。"],
    ["", "", "", "轉：嘩！結果出乎意料。"],
    ["", "", "", "合：最後，他明白了一個道理。"],
    ["總計（已完成 ✓ 數量）", "", "", "88 句"],
  ];
  const sheet = XLSX.utils.aoa_to_sheet(rows);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, sheet, "科學與發明家");
  return XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
}

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`測試失敗：${message}`);
  }
  console.log(`✓ ${message}`);
}

const result = parseWorkbook(buildSampleWorkbookBuffer());
assert(result.stories.length === 2, `應解析出 2 個故事（實際 ${result.stories.length}）`);
assert(result.warnings.length === 0, `不應產生警告（實際 ${result.warnings.length}）`);

const luke = result.stories[0];
assert(luke.personName.includes("盧克"), "人物名稱應包含「盧克」");
assert(luke.storyTitle === "幫天空的雲改名字", "故事標題應為「幫天空的雲改名字」");
assert(luke.content.start.includes("有一日"), "「起」段落應以「有一日」開頭");
assert(luke.content.development.includes("然後"), "「承」段落應包含「然後」");
assert(luke.content.turn.includes("嘩"), "「轉」段落應包含「嘩」");
assert(luke.content.ending.includes("最後"), "「合」段落應包含「最後」");
assert(result.stories[1].personName.includes("盧克"), "空白人物欄應沿用上一筆人物");

const fileName = parseImageFileName("盧克霍華德_幫天空的雲改名字_1.jpg");
assert(fileName.valid, "圖片檔名應解析成功");
assert(fileName.number === 1, "圖片編號應為 1");
assert(fileName.description === "", "新格式不應產生圖片描述");

const match = findBestMatch(
  { bigTopic: fileName.bigTopic, smallTopic: fileName.smallTopic },
  result.stories,
);
assert(match.unique, "圖片應唯一匹配到故事");
assert(match.story?.storyTitle === "幫天空的雲改名字", "應匹配到「幫天空的雲改名字」");

console.log("\n所有解析與匹配測試通過。");
