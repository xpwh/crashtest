-- Datamodel: Client, im laufenden Playtest. Benimmt sich wie ein Exploiter: schickt jedem Remote Unsinn.
-- NUR: Teil eines Namens, um ein einzelnes Remote einzukreisen. Leer = alle.
local NUR = ""
local FLUT = 40

local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local player = Players.LocalPlayer

local payloads = {
	{ "nichts", table.pack() },
	{ "nil", table.pack(nil, nil) },
	{ "negative Zahl", table.pack(-1, -1) },
	{ "riesige Zahl", table.pack(1e15, 1e15) },
	{ "NaN", table.pack(0 / 0, 0 / 0) },
	{ "unendlich", table.pack(math.huge, math.huge) },
	{ "langer Text", table.pack(string.rep("W", 20000)) },
	{ "falscher Typ", table.pack(true, "x", Vector3.new(0 / 0, 1e9, 0)) },
	{ "Tabelle", table.pack({ Price = -1, Amount = 1e9, Damage = 1e9 }) },
	{ "fremde Instanz", table.pack(workspace, player) },
	{ "eigener Charakter", table.pack(player.Character, 1e9) },
}

local places = { game:GetService("ReplicatedStorage"), workspace, player, game:GetService("Lighting") }
local remotes = {}
for _, place in places do
	for _, item in place:GetDescendants() do
		local remote = item:IsA("RemoteEvent") or item:IsA("UnreliableRemoteEvent") or item:IsA("RemoteFunction")
		local chat = item:FindFirstAncestor("DefaultChatSystemChatEvents")
		if remote and not chat and string.find(item:GetFullName(), NUR, 1, true) then table.insert(remotes, item) end
	end
end

local function call(remote, args)
	if remote:IsA("RemoteFunction") then
		local answer = "keine Antwort nach 3 s"
		task.spawn(function()
			local ok, text = pcall(function() return remote:InvokeServer(table.unpack(args, 1, args.n)) end)
			answer = if ok then "ok" else tostring(text)
		end)
		local start = os.clock()
		while answer == "keine Antwort nach 3 s" and os.clock() - start < 3 do task.wait() end
		return answer
	end
	local ok, text = pcall(function() remote:FireServer(table.unpack(args, 1, args.n)) end)
	return if ok then "gesendet" else tostring(text)
end

local log = {}
for _, remote in remotes do
	local entry = { remote = remote:GetFullName(), art = remote.ClassName, von = os.time(), auffaellig = {} }
	for _, payload in payloads do
		local answer = call(remote, payload[2])
		if answer ~= "gesendet" and answer ~= "ok" then entry.auffaellig[payload[1]] = answer end
		task.wait(0.1)
	end
	if not remote:IsA("RemoteFunction") then
		for _ = 1, FLUT do call(remote, table.pack()) end
	end
	task.wait(1.1) -- trennt die Zeitfenster, damit Serverfehler einem Remote zugeordnet werden können
	entry.bis = os.time()
	table.insert(log, entry)
end
return HttpService:JSONEncode(log)
