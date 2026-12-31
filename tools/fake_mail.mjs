// Resend, stood in for: what the sync service mails is kept in `mail`, and every other address is fetched as before.
export function fakeMail(mail) {
  const real = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url) !== 'https://api.resend.com/emails') return real(url, init);
    const { authorization, 'user-agent': program } = init.headers;
    if (mail.down || authorization !== 'Bearer ' + mail.key || !program) return Response.json({ message: `not sent to ${init.body}` }, { status: mail.down ? 503 : 403 });
    mail.push(JSON.parse(init.body));
    return Response.json({ id: 'mail-' + mail.length });
  };
  return () => { globalThis.fetch = real; };
}
