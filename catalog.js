(() => {
  const $ = (selector) => document.querySelector(selector);
  const form = $("#character-form");
  const editor = $("#editor");
  const status = $("#status");
  const formError = $("#form-error");
  const fields = {
    name: $("#name"),
    reading: $("#reading"),
    description: $("#description"),
    image: $("#image-path")
  };
  const imageFile = $("#image-file");
  const imagePreview = $("#image-preview");
  const previews = new Map();
  let selectedPreview = null;
  let characters = [];
  let editing = null;
  let indexFilter = "";
  let draftChanged = false;
  let formChanged = false;
  let previewing = false;

  function validImagePath(path) {
    if (!path) return true;
    if (!path.startsWith("images/") || /[\\?#%\u0000-\u001f]/.test(path)) return false;
    return path.split("/").every((part) => part !== "" && part !== "." && part !== "..");
  }

  function validateData(data) {
    if (!data || typeof data !== "object" || Array.isArray(data) ||
        Object.keys(data).some((key) => !["version", "characters"].includes(key)) ||
        data.version !== 1 || !Array.isArray(data.characters)) {
      throw new Error("JSON は version が 1 の名鑑データである必要があります。");
    }
    return data.characters.map((character, index) => {
      const keys = ["name", "reading", "description", "image"];
      if (!character || typeof character !== "object" || Array.isArray(character) ||
          Object.keys(character).some((key) => !keys.includes(key)) ||
          keys.some((key) => typeof character[key] !== "string") ||
          !character.name.trim() || !character.reading.trim() ||
          character.name.length > 100 || character.reading.length > 100 ||
          character.description.length > 10000 || !validImagePath(character.image)) {
        throw new Error(`${index + 1} 件目のデータが不正です。名前・読み・説明・画像パスを確認してください。`);
      }
      return {
        name: character.name,
        reading: character.reading,
        description: character.description,
        image: character.image
      };
    });
  }

  function initial(reading) {
    const first = Array.from(reading.trim().normalize("NFKC"))[0];
    if (!first) return "他";
    const code = first.codePointAt(0);
    return code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : first;
  }

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function render() {
    const query = $("#search").value.trim().toLocaleLowerCase("ja");
    const sorted = [...characters].sort((a, b) =>
      a.reading.localeCompare(b.reading, "ja") || a.name.localeCompare(b.name, "ja"));
    const initials = [...new Set(sorted.map((character) => initial(character.reading)))];
    if (indexFilter && !initials.includes(indexFilter)) indexFilter = "";
    const nav = $("#index");
    nav.replaceChildren();
    for (const value of ["", ...initials]) {
      const button = element("button", value || "すべて");
      button.type = "button";
      button.setAttribute("aria-pressed", String(value === indexFilter));
      button.addEventListener("click", () => {
        indexFilter = value;
        render();
      });
      nav.append(button);
    }

    const visible = sorted.filter((character) =>
      (!indexFilter || initial(character.reading) === indexFilter) &&
      [character.name, character.reading, character.description]
        .some((value) => value.toLocaleLowerCase("ja").includes(query)));
    $("#catalog-mode").textContent = previewing ? "下書きのプレビュー（未公開）" : "公開データを表示";
    $("#catalog-count").textContent = `${visible.length} 件 / 全 ${characters.length} 件`;
    const cards = $("#cards");
    cards.replaceChildren();
    for (const character of visible) {
      const card = element("article", undefined, "card");
      if (character.image) {
        const image = element("img");
        image.alt = `${character.name}の画像`;
        image.addEventListener("error", () => {
          image.replaceWith(element("p", `画像を表示できません: ${character.image}`, "message"));
        }, { once: true });
        image.src = previews.get(character) || character.image;
        card.append(image);
      }
      card.append(element("h3", character.name), element("p", character.reading, "hint"),
        element("p", character.description || "説明はまだありません。"));
      const actions = element("div", undefined, "actions");
      const edit = element("button", "編集");
      edit.type = "button";
      edit.setAttribute("aria-label", `${character.name}を編集`);
      edit.addEventListener("click", () => editCharacter(character));
      const remove = element("button", "削除");
      remove.type = "button";
      remove.setAttribute("aria-label", `${character.name}を下書きから削除`);
      remove.addEventListener("click", () => {
        if (!confirm(`「${character.name}」を下書きから削除しますか？`)) return;
        if (editing === character && formChanged &&
            !confirm("編集中の入力も破棄しますか？")) return;
        characters = characters.filter((item) => item !== character);
        releasePreview(character);
        if (editing === character) resetForm();
        markChanged();
      });
      actions.append(edit, remove);
      card.append(actions);
      cards.append(card);
    }
  }

  function releasePreview(character) {
    const url = previews.get(character);
    if (url) URL.revokeObjectURL(url);
    previews.delete(character);
  }

  function resetForm() {
    if (selectedPreview) URL.revokeObjectURL(selectedPreview);
    selectedPreview = null;
    editing = null;
    form.reset();
    imagePreview.hidden = true;
    imagePreview.removeAttribute("src");
    formError.hidden = true;
    formChanged = false;
    $("#form-title").textContent = "新しいキャラクター";
  }

  function mayDiscardForm() {
    return !formChanged || confirm("入力中の内容を破棄しますか？");
  }

  function editCharacter(character) {
    if (!mayDiscardForm()) return;
    resetForm();
    editing = character;
    for (const key of Object.keys(fields)) fields[key].value = character[key];
    const source = previews.get(character) || character.image;
    if (source) {
      imagePreview.src = source;
      imagePreview.hidden = false;
    }
    $("#form-title").textContent = "キャラクターを編集";
    editor.open = true;
    fields.name.focus();
  }

  function markChanged() {
    draftChanged = true;
    previewing = true;
    status.textContent = "下書きを更新しました。公開には JSON と画像の取り込みが必要です。";
    render();
  }

  form.addEventListener("input", () => { formChanged = true; });
  imageFile.addEventListener("change", () => {
    if (selectedPreview) URL.revokeObjectURL(selectedPreview);
    selectedPreview = null;
    const file = imageFile.files[0];
    if (!file) {
      imagePreview.hidden = true;
      return;
    }
    fields.image.value = `images/${file.name}`;
    selectedPreview = URL.createObjectURL(file);
    imagePreview.src = selectedPreview;
    imagePreview.hidden = false;
    formChanged = true;
  });
  imagePreview.addEventListener("error", () => {
    imagePreview.hidden = true;
    formError.textContent = "画像を表示できません。ファイルまたは保存先を確認してください。";
    formError.hidden = false;
  });
  $("#new-character").addEventListener("click", () => {
    if (!mayDiscardForm()) return;
    resetForm();
    fields.name.focus();
  });
  $("#cancel-edit").addEventListener("click", () => {
    if (mayDiscardForm()) resetForm();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const character = {
      name: fields.name.value.trim(),
      reading: fields.reading.value.trim(),
      description: fields.description.value,
      image: fields.image.value.trim()
    };
    if (!character.name || !character.reading || !validImagePath(character.image) ||
        (selectedPreview && !character.image)) {
      formError.textContent = "名前と読みを入力し、画像の保存先は images/ から始まる相対パスにしてください。";
      formError.hidden = false;
      return;
    }
    if (editing) {
      if (selectedPreview || character.image !== editing.image) releasePreview(editing);
      Object.assign(editing, character);
    } else {
      editing = character;
      characters.push(editing);
    }
    if (selectedPreview) {
      previews.set(editing, selectedPreview);
      selectedPreview = null;
    }
    resetForm();
    markChanged();
  });

  $("#search").addEventListener("input", render);
  $("#import").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    if (!file) return;
    if ((draftChanged || formChanged) && !confirm("現在の下書きと入力中の内容を破棄して JSON を読み込みますか？")) {
      event.target.value = "";
      return;
    }
    try {
      const imported = validateData(JSON.parse(await file.text()));
      for (const character of characters) releasePreview(character);
      characters = imported;
      resetForm();
      indexFilter = "";
      markChanged();
      status.textContent = "JSON を下書きに読み込みました。公開データは変更されていません。";
    } catch (cause) {
      status.textContent = `JSON を読み込めませんでした: ${cause.message}`;
      console.error("JSON の読み込みに失敗しました。", cause);
    } finally {
      event.target.value = "";
    }
  });
  $("#export").addEventListener("click", () => {
    if (formChanged && !confirm("入力中の内容はまだ下書きに保存されていません。保存済みの下書きだけを出力しますか？")) return;
    const json = JSON.stringify({ version: 1, characters }, null, 2) + "\n";
    const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
    const link = element("a");
    link.href = url;
    link.download = "characters.json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = "JSON のダウンロードを開始しました。保存先を確認し、画像は別途追加してください。";
  });
  window.addEventListener("beforeunload", (event) => {
    if (draftChanged || formChanged) {
      event.preventDefault();
      event.returnValue = "";
    }
  });

  editor.inert = true;
  fetch("characters.json")
    .then((response) => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    })
    .then((data) => {
      characters = validateData(data);
      status.textContent = "公開データを読み込みました。";
    })
    .catch((cause) => {
      $("#load-error").textContent = `公開データを読み込めませんでした: ${cause.message}。HTTP サーバーで開き、データを確認してください。空の下書きから開始します。`;
      $("#load-error").hidden = false;
      status.textContent = "公開データは表示されていません。";
      console.error("公開データの読み込みに失敗しました。", cause);
      previewing = true;
    })
    .finally(() => {
      editor.inert = false;
      render();
    });
})();
