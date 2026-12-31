# Partner API

| Request | Answer |
| --- | --- |
| `GET /contacts` | `{"ids": [...]}`: the id of every contact |
| `GET /contacts/<id>` | one contact |
| `GET /contacts/search?ids=<id>,<id>` | `{"contacts": [...]}`: the contacts with these ids, 100 at most |
| `GET /companies/<id>` | the company of a contact |

Every answer is JSON and takes about half a second.
