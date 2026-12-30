<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8">
<title>{{ $number }}</title>
<style>
@page {
  size: A4;
  margin: 14mm 0 18mm 0;
  @bottom-right {
    content: "Halaman " counter(page) " / " counter(pages);
    font: 8pt/1 Arial, sans-serif;
    color: #5b6574;
    padding-right: 14mm;
  }
}
@page :first { margin-top: 0; }
* { box-sizing: border-box; margin: 0; padding: 0; }
h1 { font-weight: inherit; }
table { text-indent: 0; border-color: inherit; }
thead { display: table-header-group; }
tfoot { display: table-footer-group; }
tr, header, .document-totals, section, footer { break-inside: avoid; page-break-inside: avoid; }
.erp-document {
  margin: 0;
  padding: 0;
  background: white;
  color: #18202a;
  width: 210mm;
  margin-inline: auto;
  font:
    10pt/1.45 Arial,
    sans-serif;
}
.erp-document article {
  padding: 14mm;
  overflow-wrap: anywhere;
}
.erp-document header {
  display: flex;
  align-items: center;
  gap: 5mm;
  border-bottom: 2px solid;
  padding-bottom: 4mm;
}
.erp-document header img {
  width: 16mm;
  height: 16mm;
  object-fit: contain;
}
.erp-document h1 {
  font-size: 20pt;
  margin-top: 6mm;
}
.erp-document dl {
  margin: 5mm 0;
}
.erp-document dl div {
  display: flex;
  gap: 4mm;
}
.erp-document dt {
  min-width: 32mm;
}
.erp-document table {
  width: 100%;
  border-collapse: collapse;
}
.erp-document th,
.erp-document td {
  padding: 2mm;
  border-bottom: 1px solid #bbb;
  text-align: right;
}
.erp-document thead th {
  background-color: #edf2f9;
  color: #0f2557;
  print-color-adjust: exact;
}
.erp-document th:first-child,
.erp-document td:first-child {
  text-align: left;
}
.erp-document .document-totals div {
  justify-content: space-between;
}
.erp-document .document-totals {
  margin-left: auto;
  max-width: 85mm;
  font-weight: bold;
}
.erp-document p {
  white-space: pre-line;
}
.erp-document section {
  display: flex;
  justify-content: space-around;
  padding-top: 16mm;
}
.erp-document footer {
  margin-top: 8mm;
  padding-top: 2mm;
  border-top: 1px solid #bbb;
  font-size: 9pt;
}
</style>
</head>
<body class="erp-document">
<article>
    <header>
        @if($logoDataUri)<img src="{{ $logoDataUri }}" alt="">@endif
        <div><strong>{{ $issuer->name }}</strong><div>{{ $issuer->address ?? '' }}</div>
            @if($issuer->npwp ?? null)<div>NPWP {{ $issuer->npwp }}</div>@endif
        </div>
    </header>
    <h1>{{ $title }}</h1>
    <strong>{{ $number }}</strong>
    <dl>
        @foreach($details as $label => $value)
            <div><dt>{{ $label }}</dt><dd>{{ $value ?? '-' }}</dd></div>
        @endforeach
    </dl>
    @yield('body')
    <dl class="document-totals">
        @foreach($totals as $label => $value)
            <div><dt>{{ $label }}</dt><dd>{{ $money($value) }}</dd></div>
        @endforeach
    </dl>
    @if($notes)<p>{{ $notes }}</p>@endif
    @yield('signatures')
    <footer>{{ $title }} · {{ $number }}</footer>
</article>
</body>
</html>
