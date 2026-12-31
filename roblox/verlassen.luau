-- Datamodel: Edit, KEIN Playtest offen. Startet einen echten Mehrspielertest, in dem Spieler im ungünstigsten Moment gehen. Legt dafür kurz ein Skript an, das danach entfernt wird.
-- EIGENER_MOMENT: Luau-Code, der auf dem Server mit "player" läuft, etwa der Aufruf der eigenen Kauf- oder Tauschfunktion. Der Spieler geht, während er noch läuft.
local EIGENER_MOMENT = ""

local ServerScriptService = game:GetService("ServerScriptService")
local StudioTestService = game:GetService("StudioTestService")
local source = [==[
local StudioTestService = game:GetService("StudioTestService")
if StudioTestService:GetTestArgs() ~= "crashtest-verlassen" then return end
local HttpService = game:GetService("HttpService")
local LogService = game:GetService("LogService")
local Players = game:GetService("Players")
local result = { momente = {} }
local problems = {}
LogService.MessageOut:Connect(function(text, kind)
	if kind == Enum.MessageType.MessageError then problems[text] = (problems[text] or 0) + 1 end
end)
local function own(player)
	EIGENER_CODE
end
local function join()
	local player
	local connection = Players.PlayerAdded:Connect(function(new) player = player or new end)
	StudioTestService:AddPlayers(1)
	local limit = os.clock() + 60
	while not player and os.clock() < limit do task.wait() end
	connection:Disconnect()
	return player or error("Der neue Spieler kam nicht an")
end
local function humanoidOf(player)
	local limit = os.clock() + 30
	while os.clock() < limit do
		local character = player.Character
		local humanoid = character and character.Parent and character:FindFirstChildOfClass("Humanoid")
		if humanoid and humanoid.Health > 0 then return humanoid end
		task.wait(0.1)
	end
	return error("Der Charakter kam nicht an")
end
-- Gibt ein Schritt einen Text zurück, passt er nicht zu diesem Spiel und zählt als ausgelassen.
local steps = {
	{ "beim Laden", function() return nil end },
	{ "beim Sterben", function(player) humanoidOf(player).Health = 0 task.wait(0.1) return nil end },
	{ "mit Werkzeug in der Hand", function(player)
		local humanoid = humanoidOf(player)
		task.wait(2)
		local backpack = player:FindFirstChildOfClass("Backpack")
		local tool = backpack and backpack:FindFirstChildOfClass("Tool")
		if not tool then return "keine Werkzeuge" end
		humanoid:EquipTool(tool)
		task.wait(0.2)
		return nil
	end },
	{ "im Sitz", function(player)
		local humanoid = humanoidOf(player)
		local seat = workspace:FindFirstChildWhichIsA("VehicleSeat", true) or workspace:FindFirstChildWhichIsA("Seat", true)
		if not seat then return "keine Sitze" end
		task.wait(1)
		seat:Sit(humanoid)
		task.wait(0.5)
		return nil
	end },
	{ "beim Neueinstieg", function(player) humanoidOf(player) task.spawn(function() player:LoadCharacterAsync() end) return nil end },
	{ "im eigenen Moment", function(player)
		if not HAT_CODE then return "EIGENER_MOMENT ist leer" end
		humanoidOf(player)
		task.wait(2)
		task.spawn(own, player)
		task.wait()
		return nil
	end },
}
local function leftovers(player, name, id)
	local list = {}
	for _, place in { workspace, game:GetService("ReplicatedStorage"), game:GetService("ServerStorage") } do
		for index, item in place:GetDescendants() do
			if index % 5000 == 0 then task.wait() end
			local mine = item.Name == name or item.Name == id or (item:IsA("ObjectValue") and item.Value == player)
			if mine and #list < 20 then table.insert(list, item:GetFullName()) end
		end
	end
	return list
end
local ok, problem = pcall(function()
	local limit = os.clock() + 60
	while #Players:GetPlayers() < 1 and os.clock() < limit do task.wait(0.2) end
	task.wait(4)
	for _, step in steps do
		local entry = { moment = step[1] }
		local fine, text = pcall(function()
			local player = join()
			local name, id = player.Name, tostring(player.UserId)
			problems = {}
			entry.ausgelassen = step[2](player)
			player:Kick("Crashtest")
			task.wait(3)
			if entry.ausgelassen then return end
			entry.nochDa = player.Parent ~= nil
			entry.uebrig = leftovers(player, name, id)
			entry.fehler = problems
		end)
		if not fine then entry.problem = tostring(text) end
		table.insert(result.momente, entry)
	end
	result.spielerAmEnde = #Players:GetPlayers()
end)
if not ok then result.problem = tostring(problem) end
StudioTestService:EndTest(HttpService:JSONEncode(result))
]==]

local empty = string.match(EIGENER_MOMENT, "^%s*$") ~= nil
source = string.gsub(source, "HAT_CODE", if empty then "false" else "true")
source = string.gsub(source, "EIGENER_CODE", function() return EIGENER_MOMENT end) -- als Funktion, sonst stört ein % im Code
local helper = Instance.new("Script")
helper.Name = "CrashtestVerlassen"
helper.Source = source
helper.Parent = ServerScriptService
local ok, answer = pcall(function() return StudioTestService:ExecuteMultiplayerTestAsync(1, "crashtest-verlassen") end)
helper:Destroy()
return if ok then tostring(answer) else "Nicht getestet: " .. tostring(answer)
