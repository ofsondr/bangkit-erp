@extends('pdf.layout')
@section('body')
@if($lines)
<table>
    <thead><tr><th>Barang</th><th>Kode pajak</th><th>DPP</th><th>PPN</th></tr></thead>
    <tbody>
    @foreach($lines as $line)
        <tr><td>{{ $line->item_name }}</td><td>{{ $line->tax_code ?? '-' }}</td><td>{{ $money($line->dpp) }}</td><td>{{ $money($line->tax_amount) }}</td></tr>
    @endforeach
    </tbody>
</table>
@endif
@endsection
