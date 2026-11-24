# 命令清单

<!-- 生成物：scripts/gen-commands.mts 照 CommandRegistry.list() 写的，不手改；过期 = test/command-replay.test.ts 红。 -->

一共 11 条，照名字排。参数不是字典、多出来的键、少了必有的键、样子不对，登记册先拒（「<名字>: …」），什么都没写；样子之外的检查（在不在、重没重）在各条命令自己里。

参数的样子（九种）：guid = 小写 8-4-4-4-12；string = 非空的字符串；number；boolean；json = 任何 JSON；list = 非空的清单（「不许重」= 里面不许有一样的）；map = 字典，键是 guid 或 string，默认非空（「可以空」另写）；tuple = 定长的清单，一格一种样子；record = 固定键的字典（多出来的键、少了必有的键都不对；带 ? 的键可省）。

## asset.remapUsers

Remaps users: references to each old asset are changed to the new one, in the given users or in every user of an old one.

- 组：asset
- 参数：
  - `map`（必有）：map guid → guid — Old asset guid to new asset guid; the old one may be gone, the new one must be in this file.
  - `within`（可省）：list of guid（不许重） — Only edit these users (default: every user of an old asset).

## asset.remove

Removes the given assets; their users are left pointing at nothing.

- 组：asset
- 参数：
  - `guids`（必有）：list of guid（不许重） — Assets in this file.

## asset.shallowCopy

Shallow copy: copies only the listed assets, each to its new guid (properties, tables and table notes; not the blob). Among the copies, a user of a listed asset now uses its copy; assets not listed keep being used as the originals (shared). For a deep copy, list everything it uses (its dependency closure).

- 组：asset
- 参数：
  - `pairs`（必有）：list of tuple [guid, guid] — [old guid, new guid] pairs.

## part.add

Adds one part to the owner's parts list, before the given part or at the end.

- 组：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：record { guid, asset, override? }
    - `guid`（必有）：guid
    - `asset`（必有）：guid — The asset this part places.
    - `override`（可省）：map string → json（可以空） — This part's own property values; each covers the property of the same name on the asset it uses.
  - `before`（可省）：string — A part's guid (a non-empty string).

## part.makeUnique

Copies the one asset the given parts place to a new guid and makes those parts place the copy.

- 组：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `guid`（必有）：guid — The new guid for the copy.

## part.remove

Removes the given parts from the owner's parts list.

- 组：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.

## part.reorder

Changes the place of one part in its owner's parts list: just before `before`, or at the end if `before` is left out.

- 组：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：string — A part's guid (a non-empty string).
  - `before`（可省）：string — A part's guid (a non-empty string).

## part.revertProperty

Removes the given parts' own value of one property, so each shows the value on the asset it uses again; a part without its own value is skipped.

- 组：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `name`（必有）：string — The property name.

## part.setAsset

Makes the given parts place another asset.

- 组：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `asset`（必有）：guid — The asset the parts will place.

## part.setOwner

Gives one part a new owner: it goes to the end of the parts list of `to`, keeping its guid and everything in it. `to` must not be the current owner (to change the order, use part.reorder).

- 组：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `part`（必有）：string — A part's guid (a non-empty string).
  - `to`（必有）：guid — The new owner (not the current one).

## part.setProperty

Sets one property on each of the given parts, one value per part; it covers the property of the same name on the asset the part uses. null is a value like any other.

- 组：part
- 参数：
  - `owner`（必有）：guid — The asset whose parts list is edited.
  - `parts`（必有）：list of string（不许重） — Part guids in the owner's parts.
  - `name`（必有）：string — The property name.
  - `values`（必有）：list of json — One value per part, in the same order.
