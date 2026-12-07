from pathlib import Path
import re
import fitz

INPUT_DIR = Path("./pdfs_input")
OUTPUT_DIR = Path("./pdfs_redacted")
OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

# 欄位標題或固定標籤（避免誤刪表格標題）
HEADER_WHITELIST = {
    "出口人",
    "買方",
    "報關人",
    "貨物名稱、商標(牌名)及規格等",
    "卸存地點代碼",
}

# 地址特徵（中文與常見英文地址詞）
ADDRESS_PATTERNS = [
    r"(路|街|大道|巷|弄|號|\d+樓|\d+F\b|Floor|Rd\.|St\.|Ave\.|Blvd\.|No\.|Dist\.)",
    r"[\u4e00-\u9fff]{2,3}(縣|市)[\u4e00-\u9fff]{1,4}(區|鄉|鎮|市)",
]

# 公司名稱特徵（中文後綴與英文公司字詞，使用單字邊界 \b 降低英文誤判）
COMPANY_PATTERNS = [
    r"(股份有限公司|有限公司|企業社|實業社|物流中心|控股|集團)",
    r"\b(CORP\.?|CORPORATION|CO\.?|LTD\.?|INC\.?|LLC|HOLDINGS|GROUP|ELECTRONIC|LOGISTICS)\b",
]

compiled_addr = [re.compile(p, re.IGNORECASE) for p in ADDRESS_PATTERNS]
compiled_comp = [re.compile(p, re.IGNORECASE) for p in COMPANY_PATTERNS]


def is_company_or_address(text: str) -> bool:
    cleaned = " ".join(text.split()).strip()
    if not cleaned or cleaned in HEADER_WHITELIST:
        return False

    # 符合任一地址規則
    if any(pat.search(cleaned) for pat in compiled_addr):
        return True

    # 符合任一公司規則
    if any(pat.search(cleaned) for pat in compiled_comp):
        return True

    return False


def auto_redact_company_and_address(src_path: Path, dst_path: Path) -> None:
    doc = fitz.open(src_path)
    for page in doc:
        # "dict" 結構可取得每一行 (line) 的文字與精確矩形座標 bbox
        page_dict = page.get_text("dict")
        for block in page_dict.get("blocks", []):
            if block.get("type") != 0:  # 0 代表文字區塊
                continue
            for line in block.get("lines", []):
                line_text = "".join(span.get("text", "") for span in line.get("spans", []))
                if is_company_or_address(line_text):
                    rect = fitz.Rect(line["bbox"])
                    # 稍微往外擴充 1pt，避免字尾邊緣沒蓋乾淨
                    rect.x0 -= 1
                    rect.y0 -= 1
                    rect.x1 += 1
                    rect.y1 += 1
                    page.add_redact_annot(rect, fill=(1, 1, 1))

        page.apply_redactions()

    doc.save(dst_path, garbage=4, deflate=True)
    doc.close()


for pdf_file in INPUT_DIR.glob("*.pdf"):
    auto_redact_company_and_address(pdf_file, OUTPUT_DIR / pdf_file.name)

print("自動判定與塗銷完成")
