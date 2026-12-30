<table>
    <thead><tr><th>Barang</th><th>Jumlah</th><th>Harga satuan</th><th>Subtotal</th></tr></thead>
    <tbody>
    @foreach($lines as $line)
        <tr><td>{{ $line->item_name ?? 'Item #'.$line->item_id }}</td><td>{{ $line->qty }} {{ ucfirst(strtolower($line->uom)) }}</td><td>{{ $money($line->unit_price) }}</td><td>{{ $money($line->subtotal) }}</td></tr>
    @endforeach
    </tbody>
</table>
