(() => {
  const section = document.getElementById("brief");
  if (!section) return;

  const byId = (id) => section.querySelector("#" + id);
  const form = byId("tr-brief-form");
  const car = byId("brief-car");
  const year = byId("brief-year");
  const notes = byId("brief-notes");
  const goals = Array.from(form.querySelectorAll('input[name="goal"]'));
  const result = byId("brief-result");
  const status = byId("brief-status");
  const manualCopy = byId("brief-manual");
  const goalLabels = { audio: "Автозвук", noise: "Шумоизоляция" };
  const presetLabels = { balance: "Баланс", voice: "Голос", bass: "Бас" };
  const audioGoal = goals.find((goal) => goal.value === "audio");
  let requestText = "";
  let chosenPreset = "";

  function setPreset(label) {
    chosenPreset = label;
    byId("brief-preset").hidden = !label;
    byId("brief-preset-label").textContent = label;
  }

  audioGoal.addEventListener("change", () => {
    if (!audioGoal.checked) setPreset("");
  });

  byId("brief-remove-preset").addEventListener("click", () => {
    setPreset("");
    audioGoal.focus();
  });

  function displayError(key, fields, message) {
    const error = byId("brief-" + key + "-error");
    error.textContent = message;
    error.hidden = !message;
    for (const field of fields) {
      if (message) {
        field.setAttribute("aria-invalid", "true");
        field.setAttribute("aria-describedby", error.id);
      } else {
        field.removeAttribute("aria-invalid");
        field.removeAttribute("aria-describedby");
      }
    }
  }

  function showForm(focusCar = false) {
    form.hidden = false;
    result.hidden = true;
    manualCopy.hidden = true;
    status.textContent = "";
    if (focusCar) car.focus();
  }

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const carName = car.value.trim();
    const modelYear = year.value.trim();
    const latestYear = new Date().getFullYear() + 1;
    const selected = goals.filter((goal) => goal.checked);
    const messages = [
      ["car", [car], carName ? "" : "Укажите марку и модель автомобиля."],
      [
        "year",
        [year],
        /^\d{4}$/.test(modelYear) &&
        Number(modelYear) >= 1886 &&
        Number(modelYear) <= latestYear
          ? ""
          : "Укажите год выпуска от 1886 до " + latestYear + ".",
      ],
      [
        "goal",
        goals,
        selected.length ? "" : "Выберите хотя бы одно направление.",
      ],
    ];
    for (const [key, fields, message] of messages)
      displayError(key, fields, message);
    const invalid = messages.find(([, , message]) => Boolean(message));
    if (invalid) {
      invalid[1][0].focus();
      return;
    }

    const vehicle = carName + ", " + modelYear + " г.";
    const task = selected.map((input) => goalLabels[input.value]).join(", ");
    const comment = notes.value.trim();
    const preset = audioGoal.checked ? chosenPreset : "";
    byId("brief-out-car").textContent = vehicle;
    byId("brief-out-goals").textContent = task;
    byId("brief-out-preset-row").hidden = !preset;
    byId("brief-out-preset").textContent = preset;
    byId("brief-out-notes-row").hidden = !comment;
    byId("brief-out-notes").textContent = comment;
    requestText = [
      "Запрос в Tuning Room",
      "",
      "Автомобиль: " + vehicle,
      "Задача: " + task,
      ...(preset ? ["Настройка со стенда: " + preset] : []),
      ...(comment ? ["Пожелания: " + comment] : []),
    ].join("\n");
    form.hidden = true;
    result.hidden = false;
    byId("brief-result-title").focus();
  });

  for (const [key, fields] of [
    ["car", [car]],
    ["year", [year]],
    ["goal", goals],
  ]) {
    for (const field of fields) {
      field.addEventListener("input", () => displayError(key, fields, ""));
    }
  }

  document.addEventListener("click", (event) => {
    const link = event.target.closest?.("[data-brief-goal]");
    if (
      !link ||
      event.defaultPrevented ||
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    )
      return;
    const target = goals.find((goal) => goal.value === link.dataset.briefGoal);
    if (!target) return;
    showForm();
    target.checked = true;
    if (target === audioGoal && link.hasAttribute("data-brief-from-listen")) {
      const setting = document.querySelector(
        'input[name="lab-preset"]:checked',
      );
      if (setting && Object.hasOwn(presetLabels, setting.value)) {
        setPreset(presetLabels[setting.value]);
      }
    }
    displayError("goal", goals, "");
  });

  byId("brief-edit").addEventListener("click", () => showForm(true));

  byId("brief-copy").addEventListener("click", async () => {
    const copiedText = requestText;
    try {
      await navigator.clipboard.writeText(copiedText);
      if (result.hidden || requestText !== copiedText) return;
      manualCopy.hidden = true;
      status.textContent = "Текст скопирован.";
    } catch {
      if (result.hidden || requestText !== copiedText) return;
      manualCopy.hidden = false;
      const field = byId("brief-copy-text");
      field.value = requestText;
      field.focus();
      field.select();
      field.setSelectionRange(0, field.value.length);
      status.textContent = "Скопируйте выделенный текст через меню браузера.";
    }
  });

  byId("brief-file").addEventListener("click", () => {
    const blob = new Blob(["\uFEFF", requestText + "\n"], {
      type: "text/plain;charset=utf-8",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "tuning-room-zapros.txt";
    section.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    status.textContent = "Файл с запросом подготовлен.";
  });

  showForm();
})();
