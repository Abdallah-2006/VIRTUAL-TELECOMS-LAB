# Lab Sheets

ضع ملف JSON واحداً لكل ورقة مختبر هنا. تُضاف ملفات `*.json` الصحيحة تلقائياً إلى قائمة **Lab Sheets**. في التطوير يراقب Vite المجلد؛ ولنسخة الإنتاج شغّل `npm run build` ثم أعد النشر.

الصيغة المطلوبة:

```json
{
  "id": "example-lab",
  "title": "Example lab",
  "group": "Communications",
  "summary": "Short description shown in the list.",
  "steps": [
    {
      "title": "Wire the circuit",
      "instructions": ["Connect an output to an input."],
      "links": [{ "from": ["bottom.masterSignals", "2kHz_SINE"], "to": ["scope.CH1", "IN"] }],
      "probes": { "CH1": ["bottom.masterSignals", "2kHz_SINE"] },
      "question": "What do you observe?"
    }
  ]
}
```

الحقول `links` و`probes` و`question` اختيارية. عرّف معرف `id` فريداً، وكتابة نقاط التوصيل بصيغة `[moduleId, portName]`، والقنوات `CH1` إلى `CH4`.
