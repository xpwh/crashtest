-- Datamodel: Edit. Liest nur, ändert nichts. Treffer sind Lesestellen, keine bewiesenen Fehler.
local HttpService = game:GetService("HttpService")
local DataStoreService = game:GetService("DataStoreService")
local result = { platz = game.PlaceId, skripte = 0, unlesbar = 0, treffer = {}, teile = 0, unverankert = 0, spawns = 0, handy = { lichterMitSchatten = 0, partikelProSekunde = 0, meshes = 0, durchsichtig = 0, genaueKollision = 0, streaming = workspace.StreamingEnabled } }

local function hit(kind, item, line, text)
	if #result.treffer < 200 then
		table.insert(result.treffer, { art = kind, ort = item:GetFullName() .. ":" .. line, text = string.sub(string.gsub(text, "^%s+", ""), 1, 140) })
	end
end

local clientPlaces = { "ReplicatedStorage", "ReplicatedFirst", "StarterGui", "StarterPlayer", "StarterPack", "Workspace" }
local function clientSees(item)
	if item:IsA("Script") and item.RunContext ~= Enum.RunContext.Client and not item:IsA("LocalScript") then return false end
	for _, name in clientPlaces do
		if item:IsDescendantOf(game:GetService(name)) then return true end
	end
	return false
end

for index, item in game:GetDescendants() do
	if index % 2000 == 0 then task.wait() end
	local ok, isScript = pcall(function() return item:IsA("LuaSourceContainer") end)
	if not ok then continue end
	if isScript then
		local readable, source = pcall(function() return (item :: any).Source end)
		if not readable then result.unlesbar += 1 continue end
		result.skripte += 1
		local lines = string.split(source, "\n")
		local visible = clientSees(item)
		for number, line in lines do
			if #line > 3000 then hit("verschleiert", item, number, string.sub(line, 1, 80)) continue end
			if string.match(line, "^%s*%-%-") then continue end
			local near = table.concat(lines, "\n", math.max(1, number - 4), number)
			local ahead = string.gsub(table.concat(lines, "\n", number, math.min(#lines, number + 40)), "%-%-[^\n]*", "")
			if string.find(line, "OnServerEvent", 1, true) or string.find(line, "OnServerInvoke", 1, true) then hit("remote", item, number, line) end
			if string.match(line, ":GetAsync%(") or string.match(line, ":SetAsync%(") or string.match(line, ":UpdateAsync%(") then
				if not string.find(near, "pcall", 1, true) then hit("datastore-ohne-pcall", item, number, line) end
				if string.find(line, ".Name", 1, true) then hit("datastore-schluessel-name", item, number, line) end
				if string.find(line, ":SetAsync(", 1, true) then hit("datastore-ueberschreibt", item, number, line) end
			end
			if string.match(line, "while%s+true%s+do") and not string.match(ahead, "[Ww]ait") then hit("schleife-ohne-wait", item, number, line) end
			if string.match(" " .. line, "[^%w_.:]wait%(") or string.match(" " .. line, "[^%w_.:]spawn%(") or string.match(" " .. line, "[^%w_.:]delay%(") then hit("veraltet", item, number, line) end
			-- Typische Spuren von Viren in kostenlosen Modellen
			if string.match(line, "require%s*%(%s*%d%d%d%d%d+") or string.match(line, "[gs]etfenv") or string.find(line, "loadstring", 1, true) then hit("hintertuer", item, number, line) end
			if string.match(line, "api/webhooks/%d+") or string.match(string.lower(line), "api_?key%s*=%s*[\"']") or string.match(string.lower(line), "secret%s*=%s*[\"']") then
				hit(if visible then "geheimnis-beim-client" else "geheimnis", item, number, "Zeile enthält einen Schlüssel oder Webhook")
			end
			if visible and string.find(line, "leaderstats", 1, true) and string.match(line, "%.Value%s*[%+%-%*]?=[^=]") then hit("geld-beim-client", item, number, line) end
			if string.find(line, ":InvokeClient(", 1, true) then hit("server-wartet-auf-client", item, number, line) end
			if string.match(line, "%.Touched:Connect") or string.match(line, "%.Touched:connect") then hit("beruehrung", item, number, line) end
			if string.find(line, "ProcessReceipt", 1, true) then hit("kauf", item, number, line) end
			if string.find(line, "BindToClose", 1, true) or string.find(line, "PlayerRemoving", 1, true) then hit("speichern-beim-verlassen", item, number, line) end
			if string.find(line, "HttpService", 1, true) and string.find(line, "Async", 1, true) or string.find(line, "RequestAsync", 1, true) then hit("http", item, number, line) end
		end
	elseif item:IsA("BasePart") and item:IsDescendantOf(workspace) then
		result.teile += 1
		if not item.Anchored and not item:FindFirstAncestorWhichIsA("Tool") then result.unverankert += 1 end
		if item:IsA("MeshPart") then result.handy.meshes += 1 end
		if item.Transparency > 0 and item.Transparency < 1 then result.handy.durchsichtig += 1 end
		if (item:IsA("MeshPart") or item:IsA("PartOperation")) and item.CollisionFidelity == Enum.CollisionFidelity.PreciseConvexDecomposition then result.handy.genaueKollision += 1 end
		if item:IsA("SpawnLocation") then result.spawns += 1 end
	elseif item:IsA("Light") and item.Shadows and item.Enabled then
		result.handy.lichterMitSchatten += 1
	elseif item:IsA("ParticleEmitter") and item.Enabled then
		result.handy.partikelProSekunde += item.Rate
	end
end

-- true heißt: Ein Playtest kann in die echten Spielerdaten schreiben.
result.echteDaten = pcall(function() DataStoreService:GetDataStore("crashtest_probe"):GetAsync("x") end)
return HttpService:JSONEncode(result)
